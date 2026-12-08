// 抽取管线：LLM → zod 校验（失败重试 1 次）→ 正则规则兜底
import { z } from "zod";
import type { LlmProvider } from "./provider";
import { selectProvider } from "./provider";
import { buildExtractMessages, EXTRACT_JSON_SCHEMA } from "./prompts/extract";
import { ruleParse } from "./rule";
import { listCategories } from "@/db/repo/categories";
import { listAccounts } from "@/db/repo/accounts";
import { toCents } from "@/lib/money";
import { isoToDate, resolveRelativeDate, today } from "@/lib/date";
import type { DraftTransaction } from "@/db/types";

const ExtractSchema = z.object({
  type: z.enum(["expense", "income", "transfer"]).nullable().optional(),
  amount: z.number().nullable().optional(),
  category_name: z.string().nullable().optional(),
  date: z.string().nullable().optional(),
  note: z.string().nullable().optional(),
  account_name: z.string().nullable().optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
});

export interface ExtractResult extends DraftTransaction {
  providerUsed: "llm" | "rule" | "none";
  providerName: string;
  elapsedMs: number;
}

function mapCategoryId(name: string | null | undefined, cats: Awaited<ReturnType<typeof listCategories>>, type: string | null): number | null {
  if (!name) return null;
  const pool = cats.filter((c) => (type ? c.type === type : true));
  const exact = pool.find((c) => c.name === name);
  if (exact) return exact.id;
  const fuzzy = pool.find((c) => c.name.includes(name) || name.includes(c.name));
  return fuzzy?.id ?? null;
}

function mapAccountId(name: string | null | undefined, accs: Awaited<ReturnType<typeof listAccounts>>): number | null {
  if (!name) return null;
  const exact = accs.find((a) => a.name === name);
  if (exact) return exact.id;
  const fuzzy = accs.find((a) => a.name.includes(name) || name.includes(a.name));
  return fuzzy?.id ?? null;
}

async function tryExtractWith(
  provider: LlmProvider,
  input: string,
  categories: Awaited<ReturnType<typeof listCategories>>,
  accounts: Awaited<ReturnType<typeof listAccounts>>,
  isOcr: boolean,
  signal?: AbortSignal,
): Promise<DraftTransaction | null> {
  const messages = buildExtractMessages({ categories, now: new Date(), isOcr }, input);
  const res = await provider.generate(messages, {
    temperature: 0,
    maxTokens: 200,
    jsonSchema: EXTRACT_JSON_SCHEMA,
    signal,
  });
  const cleaned = res.text.replace(/```json?|```/g, "").trim();
  let raw: unknown;
  try {
    raw = JSON.parse(cleaned);
  } catch {
    return null;
  }
  const parsed = ExtractSchema.safeParse(raw);
  if (!parsed.success) return null;
  const d = parsed.data;

  if (!d.type || d.amount == null) return null;
  const amountCents = toCents(d.amount);
  if (amountCents == null || amountCents <= 0) return null;

  const date = d.date && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : (resolveRelativeDate(input) ?? today());
  const note = (d.note ?? "").slice(0, 50);
  return {
    type: d.type,
    amountCents,
    categoryId: mapCategoryId(d.category_name, categories, d.type),
    accountId: mapAccountId(d.account_name, accounts),
    date,
    datetime: `${date}T00:00:00`,
    note,
    confidence: Math.round((d.confidence ?? 0.75) * 100),
    source: isOcr ? "ocr" : "ai_text",
    rawInput: input,
  };
}

/** 从一句话/OCR 文本抽取草稿；永不抛错，最差走规则兜底 */
export async function extractTransaction(
  input: string,
  opts: { isOcr?: boolean; signal?: AbortSignal } = {},
): Promise<ExtractResult> {
  const started = Date.now();
  const inputTrimmed = input.trim();
  const [categories, accounts] = await Promise.all([listCategories(), listAccounts()]);

  const provider = await selectProvider();
  if (provider) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const draft = await tryExtractWith(provider, inputTrimmed, categories, accounts, !!opts.isOcr, opts.signal);
        if (draft) {
          return {
            ...draft,
            providerUsed: "llm",
            providerName: provider.name,
            elapsedMs: Date.now() - started,
          };
        }
      } catch {
        // 超时/中断：不再重试
        if (opts.signal?.aborted) break;
      }
    }
  }

  // 规则兜底
  const r = ruleParse(inputTrimmed, categories);
  if (r.type && r.amountCents != null && r.amountCents > 0) {
    return {
      type: r.type,
      amountCents: r.amountCents,
      categoryId: r.categoryId,
      accountId: accounts[0]?.id ?? null,
      date: r.date ?? today(),
      datetime: `${r.date ?? today()}T00:00:00`,
      note: r.note ?? "",
      confidence: 40,
      source: opts.isOcr ? "ocr" : "ai_text",
      rawInput: inputTrimmed,
      providerUsed: "rule",
      providerName: "规则解析",
      elapsedMs: Date.now() - started,
    };
  }

  return {
    type: "expense",
    amountCents: null,
    categoryId: null,
    accountId: accounts[0]?.id ?? null,
    date: today(),
    datetime: `${today()}T00:00:00`,
    note: inputTrimmed.slice(0, 50),
    confidence: 0,
    source: opts.isOcr ? "ocr" : "ai_text",
    rawInput: inputTrimmed,
    providerUsed: "none",
    providerName: "未能解析",
    elapsedMs: Date.now() - started,
  };
}

/** OCR 文本先清洗再走同一条抽取管线 */
export function cleanOcrText(raw: string): string {
  const lines = raw
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[=\-—_\.·•]+$/.test(l));
  return lines.join("\n").slice(0, 800);
}
