export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

/** 下载速度：字节/秒 → 人类可读 */
export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec || bytesPerSec <= 0) return "计算中";
  return `${formatBytes(bytesPerSec)}/s`;
}

/** 剩余时间：秒 → 人类可读 */
export function formatEta(seconds: number): string {
  if (seconds == null || seconds < 0) return "计算中";
  if (seconds < 60) return `约 ${Math.max(1, Math.round(seconds))} 秒`;
  if (seconds < 3600) return `约 ${Math.round(seconds / 60)} 分钟`;
  return `约 ${(seconds / 3600).toFixed(1)} 小时`;
}
