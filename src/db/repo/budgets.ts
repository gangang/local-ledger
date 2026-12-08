import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../index";
import { budgets, categories, transactions } from "../schema";
import type { CategorySlice } from "../types";

export interface BudgetStatus {
  categoryId: number | null;
  categoryName: string;
  icon: string;
  amountCents: number;
  spentCents: number;
  pct: number; // 已用百分比
}

export async function getBudgetStatuses(month: string): Promise<BudgetStatus[]> {
  const rows = await db.select().from(budgets).where(eq(budgets.month, month));
  const out: BudgetStatus[] = [];
  for (const b of rows) {
    let spent: number;
    let name: string;
    let icon: string;
    if (b.categoryId == null) {
      const r = await db
        .select({ total: sql<number>`COALESCE(SUM(${transactions.amountCents}),0)` })
        .from(transactions)
        .where(
          and(
            eq(transactions.type, "expense"),
            sql`${transactions.date} LIKE ${month + "%"}`,
            isNull(transactions.deletedAt),
          ),
        );
      spent = r[0]?.total ?? 0;
      name = "总预算";
      icon = "📊";
    } else {
      const r = await db
        .select({ total: sql<number>`COALESCE(SUM(${transactions.amountCents}),0)` })
        .from(transactions)
        .where(
          and(
            eq(transactions.type, "expense"),
            eq(transactions.categoryId, b.categoryId),
            sql`${transactions.date} LIKE ${month + "%"}`,
            isNull(transactions.deletedAt),
          ),
        );
      const cat = await db.select().from(categories).where(eq(categories.id, b.categoryId));
      spent = r[0]?.total ?? 0;
      name = cat[0]?.name ?? "未知分类";
      icon = cat[0]?.icon ?? "🧾";
    }
    out.push({
      categoryId: b.categoryId,
      categoryName: name,
      icon,
      amountCents: b.amountCents,
      spentCents: spent,
      pct: b.amountCents > 0 ? Math.round((spent / b.amountCents) * 100) : 0,
    });
  }
  return out;
}

export async function upsertBudget(
  categoryId: number | null,
  month: string,
  amountCents: number,
): Promise<void> {
  const existing = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.month, month), categoryId == null ? sql`${budgets.categoryId} IS NULL` : eq(budgets.categoryId, categoryId)));
  if (existing.length > 0) {
    await db.update(budgets).set({ amountCents }).where(eq(budgets.id, existing[0].id));
  } else {
    await db.insert(budgets).values({ categoryId, month, amountCents, period: "monthly" });
  }
}

export async function deleteBudget(id: number): Promise<void> {
  await db.delete(budgets).where(eq(budgets.id, id));
}

export async function listBudgetsRaw(month: string): Promise<CategorySlice[]> {
  const rows = await db.select().from(budgets).where(eq(budgets.month, month));
  return rows.map((r) => ({
    categoryId: r.categoryId,
    name: "",
    icon: "",
    color: "",
    amountCents: r.amountCents,
    pct: 0,
  }));
}
