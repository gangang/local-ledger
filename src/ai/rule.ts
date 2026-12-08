// 正则规则兜底解析：AI 不可用或解析失败时保证「能记上账」
import { toCents } from "@/lib/money";
import { resolveRelativeDate, today } from "@/lib/date";
import type { Category, TxType } from "@/db/types";

export interface RuleParseResult {
  type: TxType | null;
  amountCents: number | null;
  date: string | null;
  note: string | null;
  categoryId: number | null;
}

/** 金额提取：支持 128 / 128.5 / 128元 / 花了¥128 / 1,280.50 */
export function extractAmountCents(text: string): number | null {
  const m = text.replace(/,/g, "").match(/(?:¥|￥|花了|支付|收入|到账|进账|工资|充值)?\s*(\d+(?:\.\d{1,2})?)\s*(?:元|块钱|块|RMB)?/);
  if (!m) return null;
  return toCents(m[1]);
}

/** 关键词匹配分类：精确名 → 关键词包含 */
export function matchCategory(text: string, categories: Category[], type: TxType): Category | null {
  const pool = categories.filter((c) => c.type === type || (type === "expense" && c.type === "expense"));
  // 1. 名称直接出现
  for (const c of pool) {
    if (text.includes(c.name)) return c;
  }
  // 2. 关键词命中（按关键词长度降序，长词优先）
  const scored: Array<{ c: Category; kw: string }> = [];
  for (const c of categories) {
    for (const kw of c.keywords.split(",")) {
      const k = kw.trim();
      if (k && text.includes(k)) scored.push({ c, kw: k });
    }
  }
  scored.sort((a, b) => b.kw.length - a.kw.length);
  return scored[0]?.c ?? null;
}

export function ruleParse(
  input: string,
  categories: Category[],
): RuleParseResult {
  const t = input.trim();
  const amountCents = extractAmountCents(t);

  let type: TxType | null = null;
  if (/工资|奖金|收入|到账|进账|报销|退款|红包|兼职|稿费|利息/.test(t)) type = "income";
  else if (/花了|支付|付了|消费|买|充了|缴费|扣了/.test(t)) type = "expense";
  else if (amountCents != null) type = "expense"; // 有金额无动词时默认支出

  const date = resolveRelativeDate(t) ?? today();
  const cat = type ? matchCategory(t, categories, type) : null;

  // note：去掉金额/日期/动词后的剩余短语
  const note =
    t
      .replace(/(?:¥|￥)?\d+(?:\.\d{1,2})?(?:元|块钱|块)?/g, "")
      .replace(/今天|昨日|昨天|前天|大前天/g, "")
      .replace(/(?:上?周|星期)[一二三四五六日天]|[系统]?日期.*/g, "")
      .replace(/花了|支付|付了|消费|买了|买|充了|缴费|到账|进账|了/g, "")
      .replace(/^[，。,、\s]+|[，。,、\s]+$/g, "")
      .slice(0, 30) || null;

  return {
    type,
    amountCents,
    date,
    note,
    categoryId: cat?.id ?? null,
  };
}
