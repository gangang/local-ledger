// 语音识别模型（Whisper GGUF）管理：下载（进度+续传）/切换/删除/导入
// 复用现有 expo-file-system 断点续传 + KV 存储，不动数据库 schema
import * as FileSystem from "expo-file-system/legacy";
import { getJSON, setJSON, getKV, setKV } from "@/db/repo/kv";
import { getMirrorBase } from "./modelManager";
import { downloadMultipart, probeContentLength, clearDownloadState } from "@/lib/multipartDownload";

export interface VoiceModelPreset {
  id: string;
  repo: string;
  filename: string;
  sizeBytes: number;
  label: string;
  desc: string;
}

/** Whisper 多语言模型（.bin 无 .en 后缀即为多语言，支持中文） */
export const VOICE_MODEL_PRESETS: VoiceModelPreset[] = [
  {
    id: "base",
    repo: "ggerganov/whisper.cpp",
    filename: "ggml-base.bin",
    sizeBytes: 148_000_000,
    label: "Whisper Base · 多语言（推荐）",
    desc: "约 148MB · 中文识别明显更准 · 一次下载长期用",
  },
  {
    id: "tiny",
    repo: "ggerganov/whisper.cpp",
    filename: "ggml-tiny.bin",
    sizeBytes: 75_000_000,
    label: "Whisper Tiny · 多语言",
    desc: "约 75MB · 下载快、占空间小 · 中文准确率一般",
  },
];

export interface VoiceModelRecord {
  id: string; // preset.id 或 "imported-<ts>"
  filename: string;
  localPath: string;
  sizeBytes: number;
  downloadedAt: string;
  label: string;
}

const REGISTRY_KEY = "voice.models";
const ACTIVE_KEY = "voice.activeModelId";

function voiceModelDir(): string {
  return `${FileSystem.documentDirectory ?? ""}voice-models/`;
}

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(voiceModelDir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(voiceModelDir(), { intermediates: true });
}

export async function listVoiceModels(): Promise<Array<VoiceModelRecord & { fileExists: boolean; isActive: boolean }>> {
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  const activeId = await getActiveVoiceModelId();
  const out = [];
  for (const r of records) {
    const info = await FileSystem.getInfoAsync(r.localPath);
    out.push({ ...r, fileExists: info.exists, isActive: r.id === activeId });
  }
  return out;
}

export async function getActiveVoiceModelId(): Promise<string | null> {
  return (await getKV(ACTIVE_KEY)) || null;
}

export async function getActiveVoiceModel(): Promise<VoiceModelRecord | null> {
  const activeId = await getActiveVoiceModelId();
  if (!activeId) return null;
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  const rec = records.find((r) => r.id === activeId);
  if (!rec) return null;
  const info = await FileSystem.getInfoAsync(rec.localPath);
  return info.exists ? rec : null;
}

export interface VoiceDownloadProgress {
  bytesWritten: number;
  totalBytes: number;
  pct: number;
  speedBps?: number;
  etaSeconds?: number;
}

let cancelled = false;

export function cancelVoiceDownload(): void {
  cancelled = true;
}

/** 下载语音模型（分段并发 + 进度回调），完成后登记并设为激活 */
export async function downloadVoiceModel(
  preset: VoiceModelPreset,
  onProgress: (p: VoiceDownloadProgress) => void,
): Promise<void> {
  await ensureDir();
  cancelled = false;
  const base = await getMirrorBase();
  const url = `${base}/${preset.repo}/resolve/main/${preset.filename}`;
  const dest = `${voiceModelDir()}${preset.filename}`;

  // 已存在则复用（断点续传场景）
  const existing = await FileSystem.getInfoAsync(dest);
  if (existing.exists && existing.size && existing.size > 1000) {
    await registerAndActivate({ ...preset, localPath: dest, sizeBytes: Number(existing.size) });
    onProgress({ bytesWritten: Number(existing.size), totalBytes: Number(existing.size), pct: 100 });
    return;
  }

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
  await registerAndActivate({ ...preset, localPath: dest, sizeBytes: info.exists ? Number(info.size ?? preset.sizeBytes) : preset.sizeBytes });
}

async function registerAndActivate(p: VoiceModelPreset & { localPath: string; sizeBytes: number }): Promise<void> {
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  const rec: VoiceModelRecord = {
    id: p.id,
    filename: p.filename,
    localPath: p.localPath,
    sizeBytes: p.sizeBytes,
    downloadedAt: new Date().toISOString(),
    label: p.label,
  };
  const others = records.filter((r) => r.id !== p.id);
  await setJSON(REGISTRY_KEY, [...others, rec]);
  await setKV(ACTIVE_KEY, p.id);
}

export async function activateVoiceModel(id: string): Promise<void> {
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  if (!records.some((r) => r.id === id)) return;
  await setKV(ACTIVE_KEY, id);
}

export async function deleteVoiceModel(id: string): Promise<void> {
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  const rec = records.find((r) => r.id === id);
  if (!rec) return;
  const info = await FileSystem.getInfoAsync(rec.localPath);
  if (info.exists) {
    try { await FileSystem.deleteAsync(rec.localPath, { idempotent: true }); } catch { /* ignore */ }
  }
  await setJSON(REGISTRY_KEY, records.filter((r) => r.id !== id));
  if ((await getActiveVoiceModelId()) === id) {
    const rest = records.filter((r) => r.id !== id);
    await setKV(ACTIVE_KEY, rest.length ? rest[0].id : "");
  }
  await clearDownloadState(rec.localPath);
}

/** 从用户选择的 .bin 文件导入 */
export async function importVoiceModel(sourceUri: string, filename: string): Promise<void> {
  await ensureDir();
  const dest = `${voiceModelDir()}${filename}`;
  const info = await FileSystem.getInfoAsync(dest);
  if (info.exists) await FileSystem.deleteAsync(dest, { idempotent: true });
  await FileSystem.copyAsync({ from: sourceUri, to: dest });
  const id = `imported-${Date.now()}`;
  const records = await getJSON<VoiceModelRecord[]>(REGISTRY_KEY, []);
  await setJSON(REGISTRY_KEY, [
    ...records,
    { id, filename, localPath: dest, sizeBytes: 0, downloadedAt: new Date().toISOString(), label: filename },
  ]);
  await setKV(ACTIVE_KEY, id);
}
