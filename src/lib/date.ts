// 日期分两层：date 'YYYY-MM-DD' 本地日（分组/统计），datetime ISO8601 含偏移

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/** 本地日 'YYYY-MM-DD' */
export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** 本地月 'YYYY-MM' */
export function toMonthStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

export function today(): string {
  return toDateStr(new Date());
}

export function thisMonth(): string {
  return toMonthStr(new Date());
}

/** 'YYYY-MM-DD' -> 本地零点 Date */
export function fromDateStr(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** 'YYYY-MM' -> 本地当月 1 号 Date */
export function fromMonthStr(s: string): Date {
  const [y, m] = s.split("-").map(Number);
  return new Date(y, m - 1, 1);
}

export function addMonths(month: string, delta: number): string {
  const d = fromMonthStr(month);
  d.setMonth(d.getMonth() + delta);
  return toMonthStr(d);
}

export function addDays(date: string, delta: number): string {
  const d = fromDateStr(date);
  d.setDate(d.getDate() + delta);
  return toDateStr(d);
}

export function daysInMonth(month: string): number {
  const d = fromMonthStr(month);
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

/** '2026-09' -> '2026年9月' */
export function monthLabelCN(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return `${y}年${m}月`;
}

const WEEK_CN = ["日", "一", "二", "三", "四", "五", "六"];

/** '2026-09-07' -> '9月7日 周一'（当年省略年份） */
export function dateLabelCN(date: string, todayStr: string = today()): string {
  const d = fromDateStr(date);
  const base = `${d.getMonth() + 1}月${d.getDate()}日 周${WEEK_CN[d.getDay()]}`;
  if (date === todayStr) return `今天 ${base}`;
  if (date === addDays(todayStr, -1)) return `昨天 ${base}`;
  if (date === addDays(todayStr, -2)) return `前天 ${base}`;
  if (d.getFullYear() === new Date().getFullYear()) return base;
  return `${d.getFullYear()}年${base}`;
}

/** ISO 字符串（含或不含时区偏移）-> 本地日；解析失败回退 today */
export function isoToDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return today();
  return toDateStr(d);
}

/** 当前时刻的本地 ISO 字符串（含偏移），如 2026-09-07T14:30:00+08:00 */
export function nowIso(): string {
  const d = new Date();
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? "+" : "-";
  const abs = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}` +
    `${sign}${pad2(Math.floor(abs / 60))}:${pad2(abs % 60)}`
  );
}

/** 相对时间词 -> 具体日期（规则解析/AI 解析共用） */
export function resolveRelativeDate(text: string, todayStr: string = today()): string | null {
  const t = text.trim();
  const now = fromDateStr(todayStr);
  if (/今天|今日/.test(t)) return todayStr;
  if (/昨天|昨日/.test(t)) return addDays(todayStr, -1);
  if (/前天/.test(t)) return addDays(todayStr, -2);
  if (/大前天/.test(t)) return addDays(todayStr, -3);
  const lastWeekDay = t.match(/(?:上|last\s*)?(?:周|星期)([一二三四五六日天])/);
  if (lastWeekDay) {
    const map: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0 };
    const target = map[lastWeekDay[1]];
    const diff = (now.getDay() - target + 7) % 7 || 7; // 上一个该星期几
    return addDays(todayStr, -diff);
  }
  const md = t.match(/(\d{1,2})月(\d{1,2})[日号]/);
  if (md) {
    let y = now.getFullYear();
    const m = Number(md[1]);
    if (m > now.getMonth() + 1) y -= 1; // 未来月份按去年算
    return `${y}-${pad2(m)}-${pad2(Number(md[2]))}`;
  }
  const dOnly = t.match(/(\d{1,2})[日号]/);
  if (dOnly) {
    const day = Number(dOnly[1]);
    if (day <= now.getDate()) return `${toMonthStr(now)}-${pad2(day)}`;
    const prev = addMonths(toMonthStr(now), -1);
    return `${prev}-${pad2(day)}`;
  }
  return null;
}
