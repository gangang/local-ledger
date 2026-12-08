import { db, sqlite } from "./index";
import { accounts, categories } from "./schema";
import { nowIso } from "@/lib/date";

const SYSTEM_CATEGORIES: Array<{
  name: string;
  type: "expense" | "income";
  icon: string;
  color: string;
  keywords: string;
}> = [
  // 支出 12
  { name: "餐饮", type: "expense", icon: "🍜", color: "#f97316", keywords: "吃饭,午餐,晚餐,早餐,早饭,午饭,晚饭,外卖,火锅,烧烤,奶茶,咖啡,面,饭,餐,小吃,麦当劳,肯德基,星巴克,瑞幸,美团,饿了么,食堂,宵夜,点心,甜品" },
  { name: "交通", type: "expense", icon: "🚇", color: "#3b82f6", keywords: "打车,地铁,公交,滴滴,出租,的士,高铁,火车,机票,加油,油费,停车,过路费,共享单车,骑车,通勤" },
  { name: "购物", type: "expense", icon: "🛍️", color: "#ec4899", keywords: "淘宝,京东,拼多多,天猫,买,衣服,鞋,包,化妆品,口红,护肤,手机,电脑,数码,耳机,Amazon,购物" },
  { name: "日用", type: "expense", icon: "🧻", color: "#14b8a6", keywords: "纸巾,洗衣,牙膏,牙刷,洗发水,沐浴露,日用,超市,便利店,杂物,清洁" },
  { name: "居住", type: "expense", icon: "🏠", color: "#8b5cf6", keywords: "房租,水电,燃气,水费,电费,物业,网费,宽带,房贷,暖气,住" },
  { name: "娱乐", type: "expense", icon: "🎮", color: "#06b6d4", keywords: "电影,游戏,ktv,唱,演出,演唱会,门票,会员,视频会员,腾讯,爱奇艺,网易, Steam,娱乐,旅游玩乐" },
  { name: "医疗", type: "expense", icon: "💊", color: "#ef4444", keywords: "医院,药,看病,挂号,体检,牙,眼科,门诊,输液,药店" },
  { name: "教育", type: "expense", icon: "📚", color: "#0ea5e9", keywords: "课程,书,培训,学费,考试,网课,教材,学习,知识付费" },
  { name: "旅行", type: "expense", icon: "✈️", color: "#f59e0b", keywords: "酒店,民宿,机票,景点,门票,旅行,旅游,度假,民宿,青旅" },
  { name: "宠物", type: "expense", icon: "🐱", color: "#a855f7", keywords: "猫,狗,猫粮,狗粮,宠物,疫苗,驱虫,绝育,宠物医院" },
  { name: "人情", type: "expense", icon: "🎁", color: "#f43f5e", keywords: "红包,礼物,份子,随礼,请客,送礼,生日,结婚,罚款" },
  { name: "其他", type: "expense", icon: "🧾", color: "#64748b", keywords: "" },
  // 收入 6
  { name: "工资", type: "income", icon: "💰", color: "#22c55e", keywords: "月薪,发工资,薪资,薪水,工资到账" },
  { name: "奖金", type: "income", icon: "🎉", color: "#eab308", keywords: "年终奖,季度奖,绩效,提成,奖励" },
  { name: "理财", type: "income", icon: "📈", color: "#10b981", keywords: "利息,分红,基金,股票,收益,理财,房租收入" },
  { name: "兼职", type: "income", icon: "💼", color: "#0ea5e9", keywords: "外快,副业,稿费,接单,咨询" },
  { name: "红包", type: "income", icon: "🧧", color: "#ef4444", keywords: "收到红包,转账收入,退款,报销" },
  { name: "其他收入", type: "income", icon: "🪙", color: "#64748b", keywords: "" },
];

const SYSTEM_ACCOUNTS = [
  { name: "现金", type: "cash", icon: "💵", color: "#22c55e", sort: 0 },
  { name: "微信支付", type: "wechat", icon: "💚", color: "#10b981", sort: 1 },
  { name: "支付宝", type: "alipay", icon: "💙", color: "#3b82f6", sort: 2 },
];

/** 空库时写入默认账户与系统分类 */
export function seedIfEmpty(): void {
  const now = nowIso();
  const accCount = sqlite.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM accounts")?.n ?? 0;
  if (accCount === 0) {
    db.insert(accounts).values(SYSTEM_ACCOUNTS.map((a) => ({ ...a, createdAt: now, updatedAt: now }))).run();
  }
  const catCount = sqlite.getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM categories")?.n ?? 0;
  if (catCount === 0) {
    db.insert(categories)
      .values(SYSTEM_CATEGORIES.map((c, i) => ({ ...c, sort: i, isSystem: 1 })))
      .run();
  }
}
