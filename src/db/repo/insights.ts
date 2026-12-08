import { and, desc, eq } from "drizzle-orm";
import { db } from "../index";
import { aiInsights } from "../schema";

export async function getLatestInsight(month: string): Promise<{
  month: string;
  contentMd: string;
  providerName: string;
} | null> {
  const rows = await db
    .select()
    .from(aiInsights)
    .where(and(eq(aiInsights.month, month), eq(aiInsights.kind, "monthly_summary")))
    .orderBy(desc(aiInsights.generatedAt))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  return { month: r.month, contentMd: r.contentMd, providerName: r.modelId };
}
