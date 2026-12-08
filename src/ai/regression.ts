// dev 回归面板：30 条真实口语用例，验证 AI 记账的金额/类型/分类命中率
import { extractTransaction } from "./extract";

export interface RegressionCase {
  input: string;
  expectAmountCents: number;
  expectType: "expense" | "income";
  expectCategory?: string;
}

export const REGRESSION_CASES: RegressionCase[] = [
  { input: "今天午餐和朋友吃火锅花了 128", expectAmountCents: 12800, expectType: "expense", expectCategory: "餐饮" },
  { input: "昨天打车上班 23.5", expectAmountCents: 2350, expectType: "expense", expectCategory: "交通" },
  { input: "午饭 25 元", expectAmountCents: 2500, expectType: "expense", expectCategory: "餐饮" },
  { input: "早上买了杯瑞幸 15", expectAmountCents: 1500, expectType: "expense", expectCategory: "餐饮" },
  { input: "地铁通勤花了 6块", expectAmountCents: 600, expectType: "expense", expectCategory: "交通" },
  { input: "发工资了 12500", expectAmountCents: 1250000, expectType: "income", expectCategory: "工资" },
  { input: "淘宝买了双鞋 329", expectAmountCents: 32900, expectType: "expense", expectCategory: "购物" },
  { input: "充话费 50", expectAmountCents: 5000, expectType: "expense" },
  { input: "这个月房租 3200 缴了", expectAmountCents: 320000, expectType: "expense", expectCategory: "居住" },
  { input: "昨天看了场电影 45", expectAmountCents: 4500, expectType: "expense", expectCategory: "娱乐" },
  { input: "买猫粮 89", expectAmountCents: 8900, expectType: "expense", expectCategory: "宠物" },
  { input: "上周末星巴克 38", expectAmountCents: 3800, expectType: "expense", expectCategory: "餐饮" },
  { input: "去医院看病花了 216", expectAmountCents: 21600, expectType: "expense", expectCategory: "医疗" },
  { input: "买菜 56.8", expectAmountCents: 5680, expectType: "expense", expectCategory: "餐饮" },
  { input: "加油 300", expectAmountCents: 30000, expectType: "expense", expectCategory: "交通" },
  { input: "年终奖到了 20000", expectAmountCents: 2000000, expectType: "income", expectCategory: "奖金" },
  { input: "京东买了个键盘 199", expectAmountCents: 19900, expectType: "expense", expectCategory: "购物" },
  { input: "外卖 麦当劳 42.5", expectAmountCents: 4250, expectType: "expense", expectCategory: "餐饮" },
  { input: "水电费 128 交了", expectAmountCents: 12800, expectType: "expense", expectCategory: "居住" },
  { input: "坐高铁回老家 553", expectAmountCents: 55300, expectType: "expense", expectCategory: "交通" },
  { input: "买了个_course 99", expectAmountCents: 9900, expectType: "expense", expectCategory: "教育" },
  { input: "报销到账 350", expectAmountCents: 35000, expectType: "income", expectCategory: "红包" },
  { input: "健身私教课 400", expectAmountCents: 40000, expectType: "expense" },
  { input: "给妈妈买生日礼物 258", expectAmountCents: 25800, expectType: "expense", expectCategory: "人情" },
  { input: "滴滴回家 31.2", expectAmountCents: 3120, expectType: "expense", expectCategory: "交通" },
  { input: "吃了个烧烤 96", expectAmountCents: 9600, expectType: "expense", expectCategory: "餐饮" },
  { input: "交宽带费 600 一年", expectAmountCents: 60000, expectType: "expense", expectCategory: "居住" },
  { input: "收到红包 200", expectAmountCents: 20000, expectType: "income", expectCategory: "红包" },
  { input: "奶茶两杯 32", expectAmountCents: 3200, expectType: "expense", expectCategory: "餐饮" },
  { input: "挂了个专家号 100", expectAmountCents: 10000, expectType: "expense", expectCategory: "医疗" },
];

export interface RegressionResult extends RegressionCase {
  gotAmountCents: number | null;
  gotType: string | null;
  gotCategoryId: number | null;
  gotCategoryName: string | null;
  amountOk: boolean;
  typeOk: boolean;
  categoryOk: boolean;
  providerUsed: string;
  elapsedMs: number;
}

export async function runRegression(
  onProgress?: (done: number, total: number) => void,
): Promise<{ results: RegressionResult[]; amountHit: number; typeHit: number; categoryHit: number }> {
  const { listCategories } = await import("@/db/repo/categories");
  const cats = await listCategories();
  const results: RegressionResult[] = [];
  let amountHit = 0;
  let typeHit = 0;
  let categoryHit = 0;

  for (let i = 0; i < REGRESSION_CASES.length; i++) {
    const c = REGRESSION_CASES[i];
    const d = await extractTransaction(c.input);
    const catName = d.categoryId ? (cats.find((x) => x.id === d.categoryId)?.name ?? null) : null;
    const amountOk = d.amountCents === c.expectAmountCents;
    const typeOk = d.type === c.expectType;
    const categoryOk = !c.expectCategory || catName === c.expectCategory;
    if (amountOk) amountHit++;
    if (typeOk) typeHit++;
    if (categoryOk) categoryHit++;
    results.push({
      ...c,
      gotAmountCents: d.amountCents,
      gotType: d.type,
      gotCategoryId: d.categoryId,
      gotCategoryName: catName,
      amountOk,
      typeOk,
      categoryOk,
      providerUsed: d.providerName,
      elapsedMs: d.elapsedMs,
    });
    onProgress?.(i + 1, REGRESSION_CASES.length);
  }
  return { results, amountHit, typeHit, categoryHit };
}
