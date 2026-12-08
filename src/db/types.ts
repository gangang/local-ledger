export type TxType = "expense" | "income" | "transfer";
export type CategoryType = "expense" | "income";
export type TxSource = "manual" | "ai_text" | "ocr" | "recurring";

export interface Account {
  id: number;
  name: string;
  type: string;
  initialBalanceCents: number;
  currency: string;
  icon: string;
  color: string;
  sort: number;
  archived: number;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: number;
  name: string;
  type: CategoryType;
  parentId: number | null;
  icon: string;
  color: string;
  sort: number;
  isSystem: number;
  keywords: string;
}

export interface Transaction {
  id: number;
  type: TxType;
  amountCents: number;
  accountId: number;
  targetAccountId: number | null;
  categoryId: number | null;
  date: string;
  datetime: string;
  note: string;
  source: TxSource;
  aiRawInput: string | null;
  aiConfidence: number | null;
  ocrImageUri: string | null;
  recurringRuleId: number | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

/** 交易 + 关联名称（列表展示用） */
export interface TxWithNames extends Transaction {
  categoryName: string | null;
  categoryIcon: string | null;
  accountName: string;
  accountIcon: string;
  targetAccountName: string | null;
}

export interface DayGroup {
  date: string;
  items: TxWithNames[];
  expenseCents: number;
  incomeCents: number;
}

export interface MonthSummary {
  incomeCents: number;
  expenseCents: number;
  transferOutCents: number;
  balanceCents: number; // 结余 = income - expense
}

/** AI / OCR 产出的草稿，确认后才落库 */
export interface DraftTransaction {
  type: TxType;
  amountCents: number | null;
  categoryId: number | null;
  accountId: number | null;
  date: string | null;
  datetime: string | null;
  note: string;
  confidence: number; // 0~100
  source: "ai_text" | "ocr";
  rawInput: string;
}

export interface CategorySlice {
  categoryId: number | null;
  name: string;
  icon: string;
  color: string;
  amountCents: number;
  pct: number; // 0~100
}

export interface NewTransaction {
  type: TxType;
  amountCents: number;
  accountId: number;
  targetAccountId?: number | null;
  categoryId?: number | null;
  date: string;
  datetime?: string;
  note?: string;
  source?: TxSource;
  aiRawInput?: string | null;
  aiConfidence?: number | null;
  ocrImageUri?: string | null;
}
