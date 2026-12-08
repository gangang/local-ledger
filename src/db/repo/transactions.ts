import { and, desc, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, sqlite } from "../index";
import { accounts, categories, transactions } from "../schema";
import { nowIso, thisMonth } from "@/lib/date";
import type { DayGroup, MonthSummary, NewTransaction, Transaction, TxWithNames } from "../types";

const targetAccount = alias(accounts, "target_account");

export async function createTransaction(input: NewTransaction): Promise<number> {
  const now = nowIso();
  db.insert(transactions)
    .values({
      type: input.type,
      amountCents: input.amountCents,
      accountId: input.accountId,
      targetAccountId: input.targetAccountId ?? null,
      categoryId: input.categoryId ?? null,
      date: input.date,
      datetime: input.datetime ?? `${input.date}T00:00:00`,
      note: input.note ?? "",
      source: input.source ?? "manual",
      aiRawInput: input.aiRawInput ?? null,
      aiConfidence: input.aiConfidence ?? null,
      ocrImageUri: input.ocrImageUri ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  return sqlite.getFirstSync<{ id: number }>("SELECT last_insert_rowid() AS id")!.id;
}

export async function updateTransaction(id: number, patch: Partial<NewTransaction>): Promise<void> {
  await db
    .update(transactions)
    .set({
      type: patch.type,
      amountCents: patch.amountCents,
      accountId: patch.accountId,
      targetAccountId: patch.targetAccountId ?? null,
      categoryId: patch.categoryId ?? null,
      date: patch.date,
      datetime: patch.datetime,
      note: patch.note,
      updatedAt: nowIso(),
    })
    .where(eq(transactions.id, id));
}

export async function softDeleteTransaction(id: number): Promise<void> {
  await db.update(transactions).set({ deletedAt: nowIso(), updatedAt: nowIso() }).where(eq(transactions.id, id));
}

export async function getTransaction(id: number): Promise<TxWithNames | null> {
  const rows = await db
    .select({
      tx: transactions,
      catName: categories.name,
      catIcon: categories.icon,
      accName: accounts.name,
      accIcon: accounts.icon,
      targetAccName: targetAccount.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(targetAccount, eq(targetAccount.id, transactions.targetAccountId))
    .where(eq(transactions.id, id));
  const r = rows[0];
  if (!r) return null;
  return {
    ...r.tx,
    categoryName: r.catName ?? null,
    categoryIcon: r.catIcon ?? null,
    accountName: r.accName,
    accountIcon: r.accIcon,
    targetAccountName: r.targetAccName ?? null,
  } as TxWithNames;
}

/** 某月按日分组的流水 */
export async function listByMonth(month: string): Promise<DayGroup[]> {
  const start = `${month}-01`;
  const end = `${month}-31`;
  const rows = await db
    .select({
      tx: transactions,
      catName: categories.name,
      catIcon: categories.icon,
      accName: accounts.name,
      accIcon: accounts.icon,
      targetAccName: targetAccount.name,
    })
    .from(transactions)
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(targetAccount, eq(targetAccount.id, transactions.targetAccountId))
    .where(and(gte(transactions.date, start), lte(transactions.date, end), isNull(transactions.deletedAt)))
    .orderBy(desc(transactions.date), desc(transactions.id));

  const groups = new Map<string, DayGroup>();
  for (const r of rows) {
    const item = {
      ...r.tx,
      categoryName: r.catName ?? null,
      categoryIcon: r.catIcon ?? null,
      accountName: r.accName,
      accountIcon: r.accIcon,
      targetAccountName: r.targetAccName ?? null,
    } as TxWithNames;
    let g = groups.get(r.tx.date);
    if (!g) {
      g = { date: r.tx.date, items: [], expenseCents: 0, incomeCents: 0 };
      groups.set(r.tx.date, g);
    }
    g.items.push(item);
    if (r.tx.type === "expense") g.expenseCents += r.tx.amountCents;
    if (r.tx.type === "income") g.incomeCents += r.tx.amountCents;
  }
  return [...groups.values()];
}

export async function monthSummary(month: string = thisMonth()): Promise<MonthSummary> {
  const rows = await db
    .select({ type: transactions.type, total: sql<number>`COALESCE(SUM(${transactions.amountCents}), 0)` })
    .from(transactions)
    .where(
      and(
        gte(transactions.date, `${month}-01`),
        lte(transactions.date, `${month}-31`),
        isNull(transactions.deletedAt),
      ),
    )
    .groupBy(transactions.type);
  const s: MonthSummary = { incomeCents: 0, expenseCents: 0, transferOutCents: 0, balanceCents: 0 };
  for (const r of rows) {
    if (r.type === "income") s.incomeCents = r.total;
    if (r.type === "expense") s.expenseCents = r.total;
    if (r.type === "transfer") s.transferOutCents = r.total;
  }
  s.balanceCents = s.incomeCents - s.expenseCents;
  return s;
}

export async function countTransactions(): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(transactions)
    .where(isNull(transactions.deletedAt));
  return rows[0]?.n ?? 0;
}
