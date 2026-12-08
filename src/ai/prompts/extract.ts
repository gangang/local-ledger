import type { ChatMessage } from "../provider";
import type { Category } from "@/db/types";

export interface ExtractContext {
  categories: Category[];
  now: Date;
  /** OCR 文本走小票变体 */
  isOcr?: boolean;
}

/** 抽取任务的 JSON 契约（同时用作 llama.cpp 的 json_schema 约束解码） */
export const EXTRACT_JSON_SCHEMA = {
  type: "object",
  properties: {
    type: { type: ["string", "null"], enum: ["expense", "income", "transfer", null] },
    amount: { type: ["number", "null"], description: "金额，单位元" },
    category_name: { type: ["string", "null"], description: "分类名，必须从候选中选，不确定则 null" },
    date: { type: ["string", "null"], description: "YYYY-MM-DD" },
    note: { type: ["string", "null"], description: "简短备注，去掉金额与日期" },
    account_name: { type: ["string", "null"], description: "支付账户，候选中选，不确定 null" },
    confidence: { type: ["number", "null"], description: "0~1 总体置信度" },
  },
  required: ["type", "amount", "category_name", "date", "note", "account_name", "confidence"],
} as const;

function weekdayCN(d: Date): string {
  return ["日", "一", "二", "三", "四", "五", "六"][d.getDay()];
}

function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function buildExtractMessages(ctx: ExtractContext, input: string): ChatMessage[] {
  const expenseCats = ctx.categories.filter((c) => c.type === "expense").map((c) => c.name);
  const incomeCats = ctx.categories.filter((c) => c.type === "income").map((c) => c.name);
  const keywords = ctx.categories
    .filter((c) => c.keywords)
    .map((c) => `${c.name}: ${c.keywords.split(",").slice(0, 8).join("/")}`)
    .join("\n");
  const now = ctx.now;
  const todayStr = fmtDate(now);
  const yesterdayStr = fmtDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));

  const system = `你是记账助手。从用户的一句话或小票文本中抽取一笔交易的 JSON。
严格输出 JSON，字段：type(expense支出/income收入/transfer转账)、amount(数字,元)、category_name(从候选列表选)、date(YYYY-MM-DD)、note(简短备注,去掉金额和日期)、account_name(支付账户,不确定为null)、confidence(0~1)。
规则：
1. 不确定的字段必须为 null，禁止编造。
2. category_name 只能从候选列表中选择；都不合适用"其他"(expense)或"其他收入"(income)。
3. 相对时间以今天 ${todayStr} 周${weekdayCN(now)} 为基准换算（昨天=${yesterdayStr}）。未提到日期时 date=null（由系统用当天）。
4. 只抽取一笔最主要的交易；金额单位是人民币元。

分类候选：
支出: ${expenseCats.join(", ")}
收入: ${incomeCats.join(", ")}

分类关键词参考：
${keywords}`;

  const fewshots: ChatMessage[] = [
    {
      role: "user",
      content: `今天是 ${todayStr}。输入：今天午餐和朋友吃火锅花了 128`,
    },
    {
      role: "assistant",
      content: JSON.stringify({
        type: "expense",
        amount: 128,
        category_name: "餐饮",
        date: todayStr,
        note: "午餐火锅",
        account_name: null,
        confidence: 0.95,
      }),
    },
    {
      role: "user",
      content: `今天是 ${todayStr}。输入：昨天打车上班 23.5 微信`,
    },
    {
      role: "assistant",
      content: JSON.stringify({
        type: "expense",
        amount: 23.5,
        category_name: "交通",
        date: yesterdayStr,
        note: "打车上班",
        account_name: "微信支付",
        confidence: 0.9,
      }),
    },
    {
      role: "user",
      content: `今天是 ${todayStr}。输入：发工资了 12500`,
    },
    {
      role: "assistant",
      content: JSON.stringify({
        type: "income",
        amount: 12500,
        category_name: "工资",
        date: todayStr,
        note: "工资",
        account_name: null,
        confidence: 0.9,
      }),
    },
  ];

  const task = ctx.isOcr
    ? `以下是小票/账单的 OCR 识别文本，商家名放入 note，金额取实付总额：\n${input}`
    : `今天是 ${todayStr}。输入：${input}`;

  return [
    { role: "system", content: system },
    ...fewshots,
    { role: "user", content: task },
  ];
}

/** 洞察报告：数字全部由 SQL 算好后注入，模型只做叙事 */
export function buildInsightMessages(statsJson: string, month: string): ChatMessage[] {
  return [
    {
      role: "system",
      content: `你是消费分析助手。根据给出的已计算好的统计数据，用中文写一份 ${month} 月度消费报告。
输出 Markdown，包含三部分：
## 本月总结 （3-5 句，概括收支与最大支出方向，引用给出的真实数字）
## 异常提醒 （列出异常项，没有则写"本月未发现明显异常消费"）
## 省钱建议 （2-3 条具体可执行的建议，结合最大分类）
禁止编造任何数字，只使用给定数据中的数字。语气简洁友好。`,
    },
    { role: "user", content: statsJson },
  ];
}
