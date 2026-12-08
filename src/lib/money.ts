// 金额一律以整数「分」存储，避免浮点误差

/** "128.5" / "128" / 128.5 -> 12850；非法输入返回 null */
export function toCents(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  const s = input.trim().replace(/[¥￥,，\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100);
}

/** 12850 -> "128.50"；0 -> "0.00" */
export function formatCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** 12850 -> "128.5"（用于输入框回显，去掉多余的 0） */
export function centsToInput(cents: number | null): string {
  if (cents == null) return "";
  const s = formatCents(cents);
  return s.endsWith(".00") ? s.slice(0, -3) : s.replace(/0$/, "");
}

/** 分 -> 千分位展示 "12,850.00" */
export function formatWithCommas(cents: number): string {
  const s = formatCents(cents);
  const [int, dec] = s.split(".");
  const neg = int.startsWith("-");
  const digits = neg ? int.slice(1) : int;
  return `${neg ? "-" : ""}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${dec}`;
}
