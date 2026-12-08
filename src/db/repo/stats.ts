import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "../index";
import { categories, transactions } from "../schema";
import { addDays, addMonths, today } from "@/lib/date";
import type { CategorySlice, Transaction } from "../types";

/** 分类占比（expense/income），pct 0~100 */
export async function categoryBreakdown(month: string, type: "expense" | "income"): Promise<CategorySlice[]> {
  const rows = await db
    .select({
      categoryId: transactions.categoryId,
      name: sql<string>`COALESCE(${categories.name}, '未分类')`,
      icon: sql<string>`COALESCE(${categories.icon}, '🧾')`,
      color: sql<string>`COALESCE(${categories.color}, '#64748b')`,
      total: sql<number>`SUM(${transactions.amountCents})`,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.type, type),
        gte(transactions.date, `${month}-01`),
        lte(transactions.date, `${month}-31`),
        isNull(transactions.deletedAt),
      ),
    )
    .groupBy(transactions.categoryId, categories.name, categories.icon, categories.color)
    .orderBy(desc(sql`SUM(${transactions.amountCents})`));
  const total = rows.reduce((s, r) => s + r.total, 0);
  if (total === 0) return [];
  return rows.map((r) => ({
    categoryId: r.categoryId,
    name: r.name,
    icon: r.icon,
    color: r.color,
    amountCents: r.total,
    pct: Math.round((r.total / total) * 1000) / 10,
  }));
}

/** 近 N 天每日支出（缺失日补 0） */
export async function dailyExpenseTrend(days: number): Promise<{ date: string; expenseCents: number }[]> {
  const start = addDays(today(), -(days - 1));
  const rows = await db
    .select({ date: transactions.date, total: sql<number>`SUM(${transactions.amountCents})` })
    .from(transactions)
    .where(and(eq(transactions.type, "expense"), gte(transactions.date, start), isNull(transactions.deletedAt)))
    .groupBy(transactions.date);
  const map = new Map(rows.map((r) => [r.date, r.total]));
  const out: { date: string; expenseCents: number }[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    out.push({ date: d, expenseCents: map.get(d) ?? 0 });
  }
  return out;
}

export async function topTransactions(
  month: string,
  type: "expense" | "income" = "expense",
  limit = 10,
): Promise<(Transaction & { categoryName: string | null; categoryIcon: string | null })[]> {
  const rows = await db
    .select({
      tx: transactions,
      catName: categories.name,
      catIcon: categories.icon,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.type, type),
        gte(transactions.date, `${month}-01`),
        lte(transactions.date, `${month}-31`),
        isNull(transactions.deletedAt),
      ),
    )
    .orderBy(desc(transactions.amountCents))
    .limit(limit);
  return rows.map((r) => ({ ...r.tx, categoryName: r.catName, categoryIcon: r.catIcon })) as (Transaction & {
    categoryName: string | null;
    categoryIcon: string | null;
  })[];
}

/** 环比：本月 vs 上月收支柱状图数据 */
export async function monthBarData(months: string[]): Promise<{ month: string; incomeCents: number; expenseCents: number }[]> {
  const out: { month: string; incomeCents: number; expenseCents: number }[] = [];
  for (const m of months) {
    const rows = await db
      .select({ type: transactions.type, total: sql<number>`COALESCE(SUM(${transactions.amountCents}),0)` })
      .from(transactions)
      .where(
        and(gte(transactions.date, `${m}-01`), lte(transactions.date, `${m}-31`), isNull(transactions.deletedAt)),
      )
      .groupBy(transactions.type);
    const inc = rows.find((r) => r.type === "income")?.total ?? 0;
    const exp = rows.find((r) => r.type === "expense")?.total ?? 0;
    out.push({ month: m, incomeCents: inc, expenseCents: exp });
  }
  return out;
}

export interface Anomaly {
  tx: Transaction;
  reason: string;
  zScore: number;
}

/** 基于 z-score 的异常消费：同类目近 90 天均值 + 2.5 倍标准差 */
export async function detectAnomalies(month: string): Promise<Anomaly[]> {
  const start = addDays(today(), -90);
  const rows = (await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.type, "expense"), gte(transactions.date, start), isNull(transactions.deletedAt)))) as Transaction[];
  const byCat = new Map<number | null, number[]>();
  for (const r of rows) {
    const arr = byCat.get(r.categoryId) ?? [];
    arr.push(r.amountCents);
    byCat.set(r.categoryId, arr);
  }
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;
  const anomalies: Anomaly[] = [];
  for (const [catId, amounts] of byCat) {
    if (amounts.length < 5) continue;
    const mean = amounts.reduce((a, b) => a + b, 0) / amounts.length;
    const std = Math.sqrt(amounts.reduce((s, v) => s + (v - mean) ** 2, 0) / amounts.length);
    if (std <= 0) continue;
    const monthRows = rows.filter((r) => r.date >= monthStart && r.date <= monthEnd && r.categoryId === catId);
    for (const tx of monthRows) {
      const z = (tx.amountCents - mean) / std;
      if (z >= 2.5 && tx.amountCents >= 10000) {
        const catName = catId
          ? (await db.select({ n: categories.name }).from(categories).where(eq(categories.id, catId)))[0]?.n
          : null;
        anomalies.push({
          tx,
          zScore: Math.round(z * 10) / 10,
          reason: `高于「${catName ?? "未分类"}」近 90 天平均的 ${Math.round(z * 10) / 10} 倍标准差`,
        });
      }
    }
  }
  return anomalies.sort((a, b) => b.zScore - a.zScore);
}

export function prevMonth(month: string): string {
  return addMonths(month, -1);
}
