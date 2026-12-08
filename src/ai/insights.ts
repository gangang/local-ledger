// 洞察管线：SQL 先算数 → LLM 叙事；无 LLM 时输出模板报告
import { buildInsightMessages } from "./prompts/extract";
import { selectProvider } from "./provider";
import { monthSummary } from "@/db/repo/transactions";
import { categoryBreakdown, detectAnomalies, monthBarData, prevMonth } from "@/db/repo/stats";
import { db } from "@/db";
import { aiInsights } from "@/db/schema";
import { formatCents } from "@/lib/money";
import { nowIso } from "@/lib/date";

export interface InsightReport {
  month: string;
  contentMd: string;
  providerName: string;
}

export async function generateMonthlyInsight(month: string): Promise<InsightReport> {
  const [summary, prevSummary, breakdown, anomalies, bars] = await Promise.all([
    monthSummary(month),
    monthSummary(prevMonth(month)),
    categoryBreakdown(month, "expense"),
    detectAnomalies(month),
    monthBarData([prevMonth(month), month]),
  ]);

  const stats = {
    month,
    本月收入_元: formatCents(summary.incomeCents),
    本月支出_元: formatCents(summary.expenseCents),
    本月结余_元: formatCents(summary.balanceCents),
    上月支出_元: formatCents(prevSummary.expenseCents),
    支出环比: prevSummary.expenseCents > 0 ? `${Math.round(((summary.expenseCents - prevSummary.expenseCents) / prevSummary.expenseCents) * 100)}%` : "N/A",
    支出分类占比: breakdown.slice(0, 8).map((b) => ({ 分类: b.name, 金额_元: formatCents(b.amountCents), 占比: `${b.pct}%` })),
    异常交易: anomalies.slice(0, 5).map((a) => ({
      日期: a.tx.date,
      金额_元: formatCents(a.tx.amountCents),
      备注: a.tx.note,
      原因: a.reason,
    })),
    近几月支出: bars.map((b) => ({ 月: b.month, 支出_元: formatCents(b.expenseCents) })),
  };

  const provider = await selectProvider();
  let contentMd = "";
  let providerName = "";

  if (provider) {
    try {
      const res = await provider.generate(buildInsightMessages(JSON.stringify(stats, null, 2), month), {
        temperature: 0.4,
        maxTokens: 700,
      });
      contentMd = res.text.trim();
      providerName = provider.name;
    } catch {
      contentMd = "";
    }
  }

  if (!contentMd) {
    // 无模型 / 生成失败：模板报告（数字同样来自 SQL）
    const top = breakdown.slice(0, 3);
    const env = prevSummary.expenseCents > 0
      ? `${summary.expenseCents >= prevSummary.expenseCents ? "上升" : "下降"} ${Math.abs(
          Math.round(((summary.expenseCents - prevSummary.expenseCents) / prevSummary.expenseCents) * 100),
        )}%`
      : "暂无上月数据";
    contentMd = [
      `## 本月总结`,
      `${month} 支出 **¥${formatCents(summary.expenseCents)}**，收入 ¥${formatCents(summary.incomeCents)}，结余 ¥${formatCents(summary.balanceCents)}。`,
      `支出环比${env}。`,
      top.length ? `消费最多的分类：${top.map((t) => `${t.icon}${t.name}（¥${formatCents(t.amountCents)}，${t.pct}%）`).join("、")}。` : "",
      ``,
      `## 异常提醒`,
      anomalies.length
        ? anomalies.slice(0, 5).map((a) => `- ${a.tx.date} ¥${formatCents(a.tx.amountCents)} ${a.tx.note}：${a.reason}`).join("\n")
        : `本月未发现明显异常消费。`,
      ``,
      `## 省钱建议`,
      top[0] ? `- 最大的支出方向是「${top[0].name}」（占 ${top[0].pct}%），可为其设置月预算并跟踪。` : `- 记录更多消费后可获得针对性建议。`,
      `- 每天花 30 秒记一笔，月末回看更清楚。`,
    ]
      .filter(Boolean)
      .join("\n");
    providerName = "本地模板";
  }

  await db.insert(aiInsights).values({
    month,
    kind: "monthly_summary",
    contentMd,
    modelId: providerName,
    generatedAt: nowIso(),
  });

  return { month, contentMd, providerName };
}

export async function getLatestInsight(month: string): Promise<InsightReport | null> {
  const { getLatestInsight: get } = await import("@/db/repo/insights");
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
  return get(month);
}
