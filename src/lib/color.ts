// 颜色工具：把分类主题色转成柔和浅底，用于图标容器等留白风格场景

/** '#rrggbb' + 透明度 -> 'rgba(r,g,b,a)'；无效输入回退浅灰 */
export function softTint(hex: string | null | undefined, alpha = 0.14): string {
  const value = (hex ?? "").replace("#", "");
  if (/^[0-9a-fA-F]{6}$/.test(value)) {
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return `rgba(148,163,184,${alpha})`;
}

const PALETTE = ["#f97316", "#3b82f6", "#8b5cf6", "#22c55e", "#ec4899", "#06b6d4", "#f59e0b", "#a855f7"];

/** 按名称稳定映射到一组柔和主题色（数据层未带颜色时使用） */
export function tintForName(name: string | null | undefined): string {
  const key = name ?? "";
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}
