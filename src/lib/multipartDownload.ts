// 多线程分段下载（支持断点续传）：对支持 Range 的 CDN（HF 的 Xet/CloudFront）并发取多段，
// 再流式拼接。中断时保留各段进度，再次下载从断点继续。
// 下载阶段用 legacy DownloadResumable（有进度回调 + Range 头），拼接阶段用新版
// expo-file-system 的 FileHandle 定偏移写入，避免把几百 MB 读进内存。
import * as FileSystem from "expo-file-system/legacy";
import { File } from "expo-file-system";

export interface TransferProgress {
  bytesWritten: number;
  totalBytes: number;
  pct: number;
  speedBps: number; // 瞬时速度 字节/秒
  etaSeconds: number; // 预计剩余秒数，-1 表示未知
}

export interface MultipartOptions {
  url: string;
  dest: string;
  totalBytes: number; // 已探测到的真实总大小
  parts?: number; // 并发段数，默认 6
  onProgress?: (p: TransferProgress) => void;
  shouldCancel?: () => boolean;
}

const CHUNK = 256 * 1024; // 读写分块 256KB
const STATE_FILE = "state.json";

/** 由目标路径派生固定的断点目录名：同一模型始终对应同一目录，才能续传 */
function partDirFor(dest: string): string {
  const name = dest.split("/").pop() || "model";
  const safe = name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  return `${FileSystem.cacheDirectory}mp-${safe}/`;
}

/** 清除某个下载的断点状态（删除模型 / 更换下载源时调用） */
export async function clearDownloadState(dest: string): Promise<void> {
  await FileSystem.deleteAsync(partDirFor(dest), { idempotent: true }).catch(() => {});
}

/** 从响应头里大小写不敏感地取值（Android/OkHttp 与 iOS 的 key 大小写不一致） */
function headerValue(headers: Record<string, string> | undefined, name: string): string {
  if (!headers) return "";
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) return String(headers[key] ?? "");
  }
  return "";
}

/**
 * 用 Range: bytes=0-0 探测文件真实大小。
 * 只信任 Content-Range 里的 /TOTAL，绝不用 Content-Length 兜底：
 *   - Range 请求成功时 Content-Length 恒为段长（这里是 1）；
 *   - 302 跳转时 Content-Length 是重定向 HTML 的长度（如 1085 / 317 等错误页）；
 *   两者都不是文件真实大小。曾因兜底把 317 当成总大小写进 state.json，导致分段计算全错。
 * 最多尝试 3 次，取第一个大于 1MB 的合理值；全部失败返回 null。
 */
export async function probeContentLength(url: string): Promise<number | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const probePath = `${FileSystem.cacheDirectory}probe-${Date.now()}-${attempt}.tmp`;
    try {
      const res = await FileSystem.createDownloadResumable(
        url,
        probePath,
        { headers: { Range: "bytes=0-0" } },
      ).downloadAsync();
      const cr = headerValue(res?.headers, "Content-Range");
      const match = /bytes\s+\d+-\d+\/(\d+)/i.exec(cr);
      if (match) {
        const total = Number(match[1]);
        // 所有模型都远大于 1MB；小于此值一律视为异常探测，继续重试
        if (Number.isFinite(total) && total > 1024 * 1024) return total;
      }
    } catch {
      // 本次探测失败，重试
    } finally {
      FileSystem.deleteAsync(probePath, { idempotent: true }).catch(() => {});
    }
  }
  return null;
}

/**
 * 单连接完整下载兜底：当 Range 探测失败（CDN 偶发返回错误页/限流页）时使用，
 * 不依赖探测到的总大小，下载完按实际大小登记。中断不做续传（降级场景可接受）。
 */
async function downloadSingle(
  url: string,
  dest: string,
  onProgress: ((p: TransferProgress) => void) | undefined,
  shouldCancel: (() => boolean) | undefined,
): Promise<number> {
  const lastReport = { bytes: 0, at: Date.now() };
  let dl: FileSystem.DownloadResumable | undefined;
  const emit = (written: number, total: number, force: boolean) => {
    if (!onProgress) return;
    const now = Date.now();
    const dt = (now - lastReport.at) / 1000;
    if (!force && dt < 0.4) return;
    const speedBps = dt > 0 ? Math.max(0, (written - lastReport.bytes) / dt) : 0;
    lastReport.bytes = written;
    lastReport.at = now;
    const remaining = Math.max(0, total - written);
    onProgress({
      bytesWritten: written,
      totalBytes: total,
      pct: total > 0 ? Math.min(100, Math.round((written / total) * 100)) : 0,
      speedBps,
      etaSeconds: speedBps > 0 ? Math.round(remaining / speedBps) : -1,
    });
  };
  dl = FileSystem.createDownloadResumable(url, dest, {}, (p) => {
    if (shouldCancel?.()) {
      dl?.cancelAsync().catch(() => {});
      return;
    }
    emit(p.totalBytesWritten, p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : 0, false);
  });
  if (shouldCancel?.()) throw new Error("CANCELLED");
  const result = await dl.downloadAsync();
  if (shouldCancel?.()) throw new Error("CANCELLED");
  if (!result || (result.status !== 200 && result.status !== 206)) {
    throw new Error(`下载失败 HTTP ${result?.status ?? "?"}`);
  }
  const info = await FileSystem.getInfoAsync(dest);
  const size = info.exists ? Number(info.size ?? 0) : 0;
  if (size <= 1024 * 1024) {
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    throw new Error(`下载文件异常：仅 ${size} 字节，可能拿到了错误页`);
  }
  emit(size, size, true);
  return size;
}

/** 把 tail 文件内容追加到 part 文件的 offset 位置，返回追加字节数 */
async function appendTail(partPath: string, tailPath: string, offset: number): Promise<number> {
  const info = await FileSystem.getInfoAsync(tailPath);
  const tailSize = info.exists ? Number(info.size ?? 0) : 0;
  if (tailSize <= 0) return 0;
  if (offset === 0) {
    await FileSystem.writeAsStringAsync(partPath, "", { encoding: FileSystem.EncodingType.Base64 });
  }
  const partHandle = new File(partPath).open();
  try {
    partHandle.offset = offset;
    const tailHandle = new File(tailPath).open();
    try {
      tailHandle.offset = 0;
      let pos = 0;
      while (pos < tailSize) {
        const bytes = tailHandle.readBytes(Math.min(CHUNK, tailSize - pos));
        if (!bytes.length) break;
        partHandle.writeBytes(bytes);
        pos += bytes.length;
      }
    } finally {
      tailHandle.close();
    }
  } finally {
    partHandle.close();
  }
  await FileSystem.deleteAsync(tailPath, { idempotent: true }).catch(() => {});
  return tailSize;
}

/** 并发分段下载并拼接为单个文件；中断后再调用会从断点继续。返回最终文件大小 */
export async function downloadMultipart(opts: MultipartOptions): Promise<number> {
  const { url, dest, totalBytes, parts = 6, onProgress, shouldCancel } = opts;

  // 总大小未知（探测失败）时降级为单连接下载，避免用错误的大小把分段算错
  if (totalBytes <= 0) return downloadSingle(url, dest, onProgress, shouldCancel);
  const n = Math.max(1, Math.min(parts, totalBytes));
  const segSize = Math.ceil(totalBytes / n);
  const dir = partDirFor(dest);
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });

  // 断点状态：URL / 总大小 / 段数一致才复用，否则清空旧分段重来
  const statePath = `${dir}${STATE_FILE}`;
  let resumable = false;
  try {
    const s = JSON.parse(await FileSystem.readAsStringAsync(statePath)) as {
      url: string;
      totalBytes: number;
      parts: number;
    };
    resumable = s.url === url && s.totalBytes === totalBytes && s.parts === n;
  } catch {
    resumable = false;
  }
  if (!resumable) {
    await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {});
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }

  // 每段已下载字节 = 该分段文件的实际大小
  const written = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const info = await FileSystem.getInfoAsync(`${dir}part-${i}`);
    if (info.exists) written[i] = Number(info.size ?? 0);
  }
  const saveState = async () => {
    await FileSystem.writeAsStringAsync(
      statePath,
      JSON.stringify({ url, totalBytes, parts: n, written, updatedAt: Date.now() }),
    ).catch(() => {});
  };
  await saveState();

  const lastReport = { bytes: written.reduce((a, b) => a + b, 0), at: Date.now() };
  const emit = (force = false) => {
    if (!onProgress) return;
    const now = Date.now();
    const totalWritten = written.reduce((a, b) => a + b, 0);
    const dt = (now - lastReport.at) / 1000;
    if (!force && dt < 0.4) return; // 限流
    const delta = totalWritten - lastReport.bytes;
    const speedBps = dt > 0 ? delta / dt : 0;
    const remaining = Math.max(0, totalBytes - totalWritten);
    lastReport.bytes = totalWritten;
    lastReport.at = now;
    onProgress({
      bytesWritten: totalWritten,
      totalBytes,
      pct: Math.min(100, Math.round((totalWritten / totalBytes) * 100)),
      speedBps,
      etaSeconds: speedBps > 0 ? Math.round(remaining / speedBps) : -1,
    });
  };
  emit(true); // 续传时先把已有进度报给 UI

  const tasks: Promise<void>[] = [];
  const resumables: FileSystem.DownloadResumable[] = [];
  for (let i = 0; i < n; i++) {
    const start = i * segSize;
    const end = Math.min(totalBytes - 1, start + segSize - 1);
    if (start > end) continue;
    const segLen = end - start + 1;
    const existing = written[i];
    if (existing >= segLen) continue; // 该段已完成，跳过
    const idx = i;
    const tailPath = `${dir}part-${idx}-tail`;
    await FileSystem.deleteAsync(tailPath, { idempotent: true }).catch(() => {});

    const task = (async () => {
      if (shouldCancel?.()) throw new Error("CANCELLED");
      const resumable = FileSystem.createDownloadResumable(
        url,
        tailPath,
        { headers: { Range: `bytes=${start + existing}-${end}` } },
        (progress) => {
          written[idx] = existing + progress.totalBytesWritten;
          emit();
        },
      );
      resumables.push(resumable);
      const result = await resumable.downloadAsync();
      if (!result || (result.status !== 200 && result.status !== 206)) {
        throw new Error(`分段 ${idx} 下载失败 HTTP ${result?.status ?? "?"}`);
      }
      if (shouldCancel?.()) throw new Error("CANCELLED");
      const appended = await appendTail(`${dir}part-${idx}`, tailPath, existing);
      const expected = segLen - existing;
      if (appended !== expected) {
        // 服务器未遵守 Range（返回错误页或整文件），该段数据无效：删掉重来，下次从断点重下这段
        written[idx] = existing;
        await FileSystem.deleteAsync(`${dir}part-${idx}`, { idempotent: true }).catch(() => {});
        throw new Error(`分段 ${idx} 数据异常：期望 ${expected} 字节，实际 ${appended} 字节`);
      }
      written[idx] = existing + appended;
      emit(true);
    })();
    tasks.push(task);
  }

  let downloadError: unknown = null;
  try {
    await Promise.all(tasks);
  } catch (e) {
    downloadError = e;
  } finally {
    if (downloadError) for (const r of resumables) r.cancelAsync().catch(() => {});
  }
  if (downloadError) {
    await saveState(); // 保留进度，下次从断点继续
    throw downloadError;
  }

  // 拼接：用 FileHandle 按累计偏移逐块写入最终文件
  const destFile = new File(dest);
  try {
    await FileSystem.writeAsStringAsync(dest, "", { encoding: FileSystem.EncodingType.Base64 });
    const handle = destFile.open();
    let offset = 0;
    try {
      for (let i = 0; i < n; i++) {
        if (shouldCancel?.()) throw new Error("CANCELLED");
        const partHandle = new File(`${dir}part-${i}`).open();
        try {
          const size = written[i];
          partHandle.offset = 0;
          for (let pos = 0; pos < size; pos += CHUNK) {
            if (shouldCancel?.()) throw new Error("CANCELLED");
            const bytes = partHandle.readBytes(Math.min(CHUNK, size - pos));
            if (!bytes.length) break;
            handle.offset = offset;
            handle.writeBytes(bytes);
            offset += bytes.length;
          }
        } finally {
          partHandle.close();
        }
      }
    } finally {
      handle.close();
    }
  } catch (e) {
    // 拼接中断：删掉可能不完整的目标文件，但保留分段进度供续传
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    await saveState();
    throw e;
  }

  const info = await FileSystem.getInfoAsync(dest);
  const finalSize = info.exists ? Number(info.size ?? 0) : 0;
  if (finalSize !== totalBytes) {
    await FileSystem.deleteAsync(dest, { idempotent: true }).catch(() => {});
    throw new Error(`文件大小校验失败：期望 ${totalBytes}，实际 ${finalSize}`);
  }
  // 成功：清理断点目录
  await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => {});
  emit(true);
  return finalSize;
}
