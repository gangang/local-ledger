import { and, eq, isNull } from "drizzle-orm";
import { db, sqlite } from "../index";
import { accounts, transactions } from "../schema";
import { nowIso } from "@/lib/date";
import type { Account } from "../types";

export async function listAccounts(includeArchived = false): Promise<Account[]> {
  const rows = await db
    .select()
    .from(accounts)
    .where(includeArchived ? undefined : eq(accounts.archived, 0))
    .orderBy(accounts.sort, accounts.id);
  return rows as Account[];
}

/** 余额 = 初始余额 + 收入 - 支出 + 转入 - 转出 */
export function accountBalanceCents(accountId: number): number {
  const row = sqlite
    .getFirstSync<{ bal: number | null }>(
      `SELECT
         COALESCE(SUM(CASE
           WHEN type = 'income' THEN amount_cents
           WHEN type = 'expense' THEN -amount_cents
           WHEN type = 'transfer' THEN CASE
             WHEN account_id = ? THEN -amount_cents
             WHEN target_account_id = ? THEN amount_cents
             ELSE 0 END
           ELSE 0 END), 0) AS bal
       FROM transactions
       WHERE deleted_at IS NULL AND (account_id = ? OR target_account_id = ?)`,
      [accountId, accountId, accountId, accountId],
    );
  return row?.bal ?? 0;
}

export async function createAccount(input: {
  name: string;
  type?: string;
  initialBalanceCents?: number;
  icon?: string;
  color?: string;
}): Promise<void> {
  const now = nowIso();
  await db.insert(accounts).values({
    name: input.name,
    type: input.type ?? "virtual",
    initialBalanceCents: input.initialBalanceCents ?? 0,
    icon: input.icon ?? "💳",
    color: input.color ?? "#4f7cff",
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateAccount(
  id: number,
  patch: Partial<Pick<Account, "name" | "type" | "initialBalanceCents" | "icon" | "color" | "sort" | "archived">>,
): Promise<void> {
  await db
    .update(accounts)
    .set({ ...patch, updatedAt: nowIso() })
    .where(eq(accounts.id, id));
}

export async function deleteAccount(id: number): Promise<void> {
  // 有交易的账户只归档，不允许硬删
  const n =
    sqlite.getFirstSync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM transactions WHERE deleted_at IS NULL AND (account_id = ? OR target_account_id = ?)",
      [id, id],
    )?.n ?? 0;
  if (n === 0) {
    await db.delete(accounts).where(eq(accounts.id, id));
  } else {
    await updateAccount(id, { archived: 1 });
  }
}

/** 未删除的交易使用中的账户 id 集合（供校验） */
export async function usedAccountIds(): Promise<Set<number>> {
  const rows = await db
    .select({ accountId: transactions.accountId })
    .from(transactions)
    .where(and(isNull(transactions.deletedAt)));
  return new Set(rows.map((r) => r.accountId));
}
