// dev 辅助：生成样例数据，方便开发图表/AI 洞察
import { db } from "./index";
import { transactions } from "./schema";
import { createTransaction } from "./repo/transactions";
import { listCategories } from "./repo/categories";
import { listAccounts } from "./repo/accounts";
import { addDays, nowIso, thisMonth, addMonths, today } from "@/lib/date";

const SAMPLES: Array<{ cat: string; notes: string[]; min: number; max: number }> = [
  { cat: "餐饮", notes: ["午餐", "外卖", "咖啡", "和朋友吃火锅", "早餐", "公司食堂"], min: 800, max: 12800 },
  { cat: "交通", notes: ["地铁", "打车上班", "公交", "加油"], min: 200, max: 30000 },
  { cat: "购物", notes: ["淘宝", "买衣服", "京东购物"], min: 3900, max: 29900 },
  { cat: "日用", notes: ["超市", "便利店"], min: 1000, max: 9900 },
  { cat: "娱乐", notes: ["电影票", "游戏充值", "视频会员"], min: 1500, max: 19800 },
  { cat: "居住", notes: ["房租", "水电费"], min: 50000, max: 300000 },
  { cat: "医疗", notes: ["买药", "挂号"], min: 1000, max: 20000 },
];

export async function seedSampleTransactions(): Promise<number> {
  const cats = await listCategories();
  const accs = await listAccounts();
  if (cats.length === 0 || accs.length === 0) return 0;
  const months = [thisMonth(), addMonths(thisMonth(), -1), addMonths(thisMonth(), -2)];
  const now = nowIso();
  let count = 0;

  for (const m of months) {
    const salaryId = cats.find((c) => c.name === "工资")?.id;
    await createTransaction({
      type: "income",
      amountCents: 1250000,
      accountId: accs[1]?.id ?? accs[0].id,
      categoryId: salaryId ?? null,
      date: `${m}-10`,
      note: "工资",
    });
    count++;
    // 每月 25~35 笔支出，集中在当月到今天
    const n = 25 + Math.floor(Math.random() * 10);
    for (let i = 0; i < n; i++) {
      const s = SAMPLES[Math.floor(Math.random() * SAMPLES.length)];
      const cat = cats.find((c) => c.name === s.cat);
      let day = 1 + Math.floor(Math.random() * 28);
      const maxDay = m === thisMonth() ? Math.max(1, Number(today().slice(-2))) : 28;
      if (day > maxDay) day = maxDay;
      const amount = s.min + Math.floor(Math.random() * (s.max - s.min));
      await db.insert(transactions).values({
        type: "expense",
        amountCents: amount,
        accountId: accs[Math.floor(Math.random() * accs.length)].id,
        categoryId: cat?.id ?? null,
        date: addDays(`${m}-${String(day).padStart(2, "0")}`, 0),
        datetime: now,
        note: s.notes[Math.floor(Math.random() * s.notes.length)],
        createdAt: now,
        updatedAt: now,
      });
      count++;
    }
  }
  return count;
}
