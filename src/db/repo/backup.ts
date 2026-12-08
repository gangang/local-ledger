import { db, sqlite } from "../index";
import {
  accounts,
  aiInsights,
  budgets,
  categories,
  kv,
  modelRegistry,
  recurringRules,
  tags,
  transactionTags,
  transactions,
} from "../schema";

export interface BackupPayload {
  version: number;
  exportedAt: string;
  accounts: unknown[];
  categories: unknown[];
  transactions: unknown[];
  tags: unknown[];
  transaction_tags: unknown[];
  budgets: unknown[];
  recurring_rules: unknown[];
  ai_insights: unknown[];
  model_registry: unknown[];
  kv: unknown[];
}

export async function exportBackup(): Promise<BackupPayload> {
  const [acc, cat, tx, tg, tt, bud, rec, ins, mr, kvs] = await Promise.all([
    db.select().from(accounts),
    db.select().from(categories),
    db.select().from(transactions),
    db.select().from(tags),
    db.select().from(transactionTags),
    db.select().from(budgets),
    db.select().from(recurringRules),
    db.select().from(aiInsights),
    db.select().from(modelRegistry),
    db.select().from(kv),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    accounts: acc,
    categories: cat,
    transactions: tx,
    tags: tg,
    transaction_tags: tt,
    budgets: bud,
    recurring_rules: rec,
    ai_insights: ins,
    model_registry: mr,
    kv: kvs,
  };
}

const BACKUP_TABLES = [
  "accounts",
  "categories",
  "transactions",
  "tags",
  "transaction_tags",
  "budgets",
  "recurring_rules",
  "ai_insights",
  "model_registry",
  "kv",
] as const;

/** 恢复：清空后整批写入（调用方需先确认）；用同步事务保证原子性 */
export async function importBackup(payload: BackupPayload): Promise<void> {
  if (!payload || typeof payload !== "object") {
    throw new Error("备份文件格式错误");
  }
  if (payload.version !== 1) {
    throw new Error(`不支持的备份版本：${String(payload.version)}`);
  }
  for (const key of BACKUP_TABLES) {
    if (!Array.isArray((payload as unknown as Record<string, unknown>)[key])) {
      throw new Error(`备份缺少 ${key} 数据表，可能被截断或损坏`);
    }
  }
  sqlite.withTransactionSync(() => {
    for (const t of [transactionTags, transactions, tags, budgets, recurringRules, aiInsights, modelRegistry, categories, accounts, kv]) {
      db.delete(t).run();
    }
    if (payload.accounts?.length) db.insert(accounts).values(payload.accounts as never[]).run();
    if (payload.categories?.length) db.insert(categories).values(payload.categories as never[]).run();
    if (payload.transactions?.length) db.insert(transactions).values(payload.transactions as never[]).run();
    if (payload.tags?.length) db.insert(tags).values(payload.tags as never[]).run();
    if (payload.transaction_tags?.length) db.insert(transactionTags).values(payload.transaction_tags as never[]).run();
    if (payload.budgets?.length) db.insert(budgets).values(payload.budgets as never[]).run();
    if (payload.recurring_rules?.length) db.insert(recurringRules).values(payload.recurring_rules as never[]).run();
    if (payload.ai_insights?.length) db.insert(aiInsights).values(payload.ai_insights as never[]).run();
    if (payload.model_registry?.length) db.insert(modelRegistry).values(payload.model_registry as never[]).run();
    if (payload.kv?.length) db.insert(kv).values(payload.kv as never[]).run();
  });
}

export function transactionsToCsv(rows: Array<{
  id: number;
  type: string;
  amountCents: number;
  date: string;
  note: string;
  categoryName?: string | null;
  accountName?: string | null;
}>): string {
  const header = "ID,类型,日期,金额(元),分类,账户,备注";
  const typeCN: Record<string, string> = { expense: "支出", income: "收入", transfer: "转账" };
  const lines = rows.map((r) =>
    [
      r.id,
      typeCN[r.type] ?? r.type,
      r.date,
      (r.amountCents / 100).toFixed(2),
      `"${(r.categoryName ?? "").replace(/"/g, '""')}"`,
      `"${(r.accountName ?? "").replace(/"/g, '""')}"`,
      `"${r.note.replace(/"/g, '""')}"`,
    ].join(","),
  );
  // BOM 保证 Excel/Numbers 中文不乱码
  return "﻿" + [header, ...lines].join("\n");
}
