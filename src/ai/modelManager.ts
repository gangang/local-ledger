// 模型管理：目录/下载（进度+续传）/导入/删除/激活
// 使用 expo-file-system 经典 API（SDK 54 中位于 legacy 子路径）
import * as FileSystem from "expo-file-system/legacy";
import { eq } from "drizzle-orm";
import { db, sqlite } from "@/db";
import { modelRegistry } from "@/db/schema";
import { getKV, setKV } from "@/db/repo/kv";
import { nowIso } from "@/lib/date";
import { downloadMultipart, probeContentLength, clearDownloadState } from "@/lib/multipartDownload";

export interface ModelPreset {
  repo: string;
  filename: string;
  sizeBytes: number;
  quant: string;
  label: string;
  desc: string;
}

/** 预设模型目录（默认国内镜像 hf-mirror.com，可在设置里换回 https://huggingface.co） */
export const MODEL_PRESETS: ModelPreset[] = [
  {
    repo: "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
    filename: "qwen2.5-1.5b-instruct-q4_k_m.gguf",
    sizeBytes: 1_070_000_000, // 约 1GB，以下载到的实际大小为准
    quant: "Q4_K_M",
    label: "Qwen2.5-1.5B (推荐)",
    desc: "约 1GB · 中文能力好 · 大多数手机可用",
  },
  {
    repo: "Qwen/Qwen2.5-0.5B-Instruct-GGUF",
    filename: "qwen2.5-0.5b-instruct-q4_k_m.gguf",
    sizeBytes: 400_000_000,
    quant: "Q4_K_M",
    label: "Qwen2.5-0.5B (低配机)",
    desc: "约 400MB · 老旧手机首选 · 能力较弱",
  },
  {
    repo: "Qwen/Qwen2.5-3B-Instruct-GGUF",
    filename: "qwen2.5-3b-instruct-q4_k_m.gguf",
    sizeBytes: 2_000_000_000,
    quant: "Q4_K_M",
    label: "Qwen2.5-3B (效果最好)",
    desc: "约 2GB · 需要较新手机 · 解析更准",
  },
];

export async function getMirrorBase(): Promise<string> {
  return (await getKV("ai.model_mirror")) ?? "https://hf-mirror.com";
}

export async function setMirrorBase(url: string): Promise<void> {
  await setKV("ai.model_mirror", url.replace(/\/$/, ""));
}

function modelDir(): string {
  return `${FileSystem.documentDirectory ?? ""}models/`;
}

function modelFilePath(filename: string): string {
  return `${modelDir()}${filename}`;
}

async function ensureModelDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(modelDir());
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(modelDir(), { intermediates: true });
  }
}

export interface ModelInfo {
  id: number;
  repo: string;
  filename: string;
  sizeBytes: number;
  quant: string;
  isActive: boolean;
  downloadedAt: string | null;
  fileExists: boolean;
}

export async function listModels(): Promise<ModelInfo[]> {
  const rows = await db.select().from(modelRegistry);
  const out: ModelInfo[] = [];
  for (const r of rows) {
    const info = await FileSystem.getInfoAsync(r.localPath);
    out.push({
      id: r.id,
      repo: r.repo,
      filename: r.filename,
      sizeBytes: r.sizeBytes,
      quant: r.quant,
      isActive: !!r.isActive,
      downloadedAt: r.downloadedAt,
      fileExists: info.exists,
    });
  }
  return out;
}

export interface DownloadProgress {
  bytesWritten: number;
  totalBytes: number;
  pct: number;
  speedBps?: number;
  etaSeconds?: number;
}

let cancelled = false;

export function cancelDownload(): void {
  cancelled = true;
}

/** 下载模型（分段并发 + 进度回调）；返回 registry id */
export async function downloadModel(
  preset: ModelPreset,
  onProgress: (p: DownloadProgress) => void,
): Promise<number> {
  await ensureModelDir();
  cancelled = false;
  const base = await getMirrorBase();
  const url = `${base}/${preset.repo}/resolve/main/${preset.filename}`;
  const dest = modelFilePath(preset.filename);

  // 探测失败时传 0，由 downloadMultipart 自动降级为单连接下载（不依赖总大小）
  const total = (await probeContentLength(url)) ?? 0;
  await downloadMultipart({
    url,
    dest,
    totalBytes: total,
    parts: 6,
    onProgress: (p) =>
      onProgress({
        bytesWritten: p.bytesWritten,
        totalBytes: p.totalBytes,
        pct: p.pct,
        speedBps: p.speedBps,
        etaSeconds: p.etaSeconds,
      }),
    shouldCancel: () => cancelled,
  });

  const info = await FileSystem.getInfoAsync(dest);
  await deactivateAll();
  db.insert(modelRegistry)
    .values({
      repo: preset.repo,
      filename: preset.filename,
      sizeBytes: info.exists ? Number(info.size ?? preset.sizeBytes) : preset.sizeBytes,
      quant: preset.quant,
      localPath: dest,
      isActive: 1,
      downloadedAt: nowIso(),
    })
    .run();
  return sqlite.getFirstSync<{ id: number }>("SELECT last_insert_rowid() AS id")!.id;
}

/** 从用户选择的 gguf 文件导入 */
export async function importGguf(sourceUri: string, filename: string): Promise<number> {
  await ensureModelDir();
  const dest = modelFilePath(filename);
  const info = await FileSystem.getInfoAsync(dest);
  if (info.exists) await FileSystem.deleteAsync(dest, { idempotent: true });
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  await deactivateAll();
  db.insert(modelRegistry)
    .values({
      repo: "imported",
      filename,
      sizeBytes: 0,
      quant: "unknown",
      localPath: dest,
      isActive: 1,
      downloadedAt: nowIso(),
    })
    .run();
  return sqlite.getFirstSync<{ id: number }>("SELECT last_insert_rowid() AS id")!.id;
}

export async function activateModel(id: number): Promise<void> {
  await deactivateAll();
  await db.update(modelRegistry).set({ isActive: 1 }).where(eq(modelRegistry.id, id));
  const { llamaRnProvider } = await import("./providers/llama-rn");
  await llamaRnProvider.dispose(); // 下次生成时重新加载
}

async function deactivateAll(): Promise<void> {
  await db.update(modelRegistry).set({ isActive: 0 }).where(eq(modelRegistry.isActive, 1));
}

export async function deleteModel(id: number): Promise<void> {
  const rows = await db.select().from(modelRegistry).where(eq(modelRegistry.id, id));
  const r = rows[0];
  if (!r) return;
  const info = await FileSystem.getInfoAsync(r.localPath);
  if (info.exists) {
    try {
      await FileSystem.deleteAsync(r.localPath, { idempotent: true });
    } catch {
      /* ignore */
    }
  }
  await db.delete(modelRegistry).where(eq(modelRegistry.id, id));
  await clearDownloadState(r.localPath);
}
