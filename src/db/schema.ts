import { sqliteTable, integer, text, index, primaryKey } from "drizzle-orm/sqlite-core";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull().default("virtual"), // cash|bank|credit|alipay|wechat|virtual
  initialBalanceCents: integer("initial_balance_cents").notNull().default(0),
  currency: text("currency").notNull().default("CNY"),
  icon: text("icon").notNull().default("💳"),
  color: text("color").notNull().default("#4f7cff"),
  sort: integer("sort").notNull().default(0),
  archived: integer("archived").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    type: text("type").notNull(), // expense|income
    parentId: integer("parent_id"),
    icon: text("icon").notNull().default("🧾"),
    color: text("color").notNull().default("#64748b"),
    sort: integer("sort").notNull().default(0),
    isSystem: integer("is_system").notNull().default(0),
    keywords: text("keywords").notNull().default(""), // 逗号分隔，注入 AI prompt + 规则兜底
  },
  (t) => [index("idx_cat_type_sort").on(t.type, t.sort)],
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").notNull(), // expense|income|transfer
    amountCents: integer("amount_cents").notNull(),
    accountId: integer("account_id").notNull(),
    targetAccountId: integer("target_account_id"), // 转账收款账户
    categoryId: integer("category_id"),
    date: text("date").notNull(), // 'YYYY-MM-DD' 本地日
    datetime: text("datetime").notNull(), // ISO8601 含偏移
    note: text("note").notNull().default(""),
    source: text("source").notNull().default("manual"), // manual|ai_text|ocr|recurring
    aiRawInput: text("ai_raw_input"),
    aiConfidence: integer("ai_confidence"), // 0~100
    ocrImageUri: text("ocr_image_uri"),
    recurringRuleId: integer("recurring_rule_id"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (t) => [
    index("idx_tx_date").on(t.date),
    index("idx_tx_cat_date").on(t.categoryId, t.date),
    index("idx_tx_account_date").on(t.accountId, t.date),
    index("idx_tx_type_date").on(t.type, t.date),
  ],
);

export const tags = sqliteTable("tags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").notNull().default("#64748b"),
  sort: integer("sort").notNull().default(0),
});

export const transactionTags = sqliteTable(
  "transaction_tags",
  {
    transactionId: integer("transaction_id").notNull(),
    tagId: integer("tag_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.transactionId, t.tagId] })],
);

export const budgets = sqliteTable(
  "budgets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id"), // null = 总预算
    period: text("period").notNull().default("monthly"),
    amountCents: integer("amount_cents").notNull(),
    month: text("month").notNull(), // 'YYYY-MM'
  },
  (t) => [index("idx_budget_month").on(t.month)],
);

export const recurringRules = sqliteTable("recurring_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  type: text("type").notNull(), // expense|income|transfer
  amountCents: integer("amount_cents").notNull(),
  accountId: integer("account_id").notNull(),
  targetAccountId: integer("target_account_id"),
  categoryId: integer("category_id"),
  note: text("note").notNull().default(""),
  freq: text("freq").notNull().default("monthly"), // daily|weekly|monthly
  interval: integer("interval").notNull().default(1),
  nextDate: text("next_date").notNull(), // 'YYYY-MM-DD'
  lastGenerated: text("last_generated"),
  enabled: integer("enabled").notNull().default(1),
});

export const aiInsights = sqliteTable("ai_insights", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  month: text("month").notNull(), // 'YYYY-MM'
  kind: text("kind").notNull(), // monthly_summary|anomaly|saving_tip
  contentMd: text("content_md").notNull(),
  modelId: text("model_id").notNull().default(""),
  generatedAt: text("generated_at").notNull(),
});

export const modelRegistry = sqliteTable("model_registry", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  repo: text("repo").notNull().default(""), // e.g. Qwen/Qwen2.5-1.5B-Instruct-GGUF
  filename: text("filename").notNull(), // gguf 文件名
  sizeBytes: integer("size_bytes").notNull().default(0),
  sha256: text("sha256").notNull().default(""),
  quant: text("quant").notNull().default("Q4_K_M"),
  localPath: text("local_path").notNull(),
  isActive: integer("is_active").notNull().default(0),
  downloadedAt: text("downloaded_at"),
});

export const kv = sqliteTable("kv", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
