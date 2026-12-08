import { openDatabaseSync } from "expo-sqlite";
import { drizzle } from "drizzle-orm/expo-sqlite";
import * as schema from "./schema";

export const sqlite = openDatabaseSync("ledger.db");
export const db = drizzle(sqlite, { schema });
export { schema };

// 手写迁移：以 PRAGMA user_version 为版本号，逐版本执行 SQL
const V1 = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'virtual',
  initial_balance_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'CNY',
  icon TEXT NOT NULL DEFAULT '💳',
  color TEXT NOT NULL DEFAULT '#4f7cff',
  sort INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  parent_id INTEGER,
  icon TEXT NOT NULL DEFAULT '🧾',
  color TEXT NOT NULL DEFAULT '#64748b',
  sort INTEGER NOT NULL DEFAULT 0,
  is_system INTEGER NOT NULL DEFAULT 0,
  keywords TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_cat_type_sort ON categories (type, sort);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  target_account_id INTEGER,
  category_id INTEGER,
  date TEXT NOT NULL,
  datetime TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'manual',
  ai_raw_input TEXT,
  ai_confidence INTEGER,
  ocr_image_uri TEXT,
  recurring_rule_id INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions (date);
CREATE INDEX IF NOT EXISTS idx_tx_cat_date ON transactions (category_id, date);
CREATE INDEX IF NOT EXISTS idx_tx_account_date ON transactions (account_id, date);
CREATE INDEX IF NOT EXISTS idx_tx_type_date ON transactions (type, date);
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#64748b',
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS transaction_tags (
  transaction_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (transaction_id, tag_id)
);
CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER,
  period TEXT NOT NULL DEFAULT 'monthly',
  amount_cents INTEGER NOT NULL,
  month TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_budget_month ON budgets (month);
CREATE TABLE IF NOT EXISTS recurring_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  account_id INTEGER NOT NULL,
  target_account_id INTEGER,
  category_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  freq TEXT NOT NULL DEFAULT 'monthly',
  interval INTEGER NOT NULL DEFAULT 1,
  next_date TEXT NOT NULL,
  last_generated TEXT,
  enabled INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS ai_insights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  month TEXT NOT NULL,
  kind TEXT NOT NULL,
  content_md TEXT NOT NULL,
  model_id TEXT NOT NULL DEFAULT '',
  generated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS model_registry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repo TEXT NOT NULL DEFAULT '',
  filename TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  quant TEXT NOT NULL DEFAULT 'Q4_K_M',
  local_path TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0,
  downloaded_at TEXT
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const MIGRATIONS: string[] = [V1];

export function runMigrations(): void {
  const row = sqlite.getFirstSync<{ user_version: number }>("PRAGMA user_version");
  let v = row?.user_version ?? 0;
  for (; v < MIGRATIONS.length; v++) {
    sqlite.withTransactionSync(() => {
      sqlite.execSync(MIGRATIONS[v]);
      sqlite.execSync(`PRAGMA user_version = ${v + 1}`);
    });
  }
}
