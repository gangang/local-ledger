import { asc, eq } from "drizzle-orm";
import { db } from "../index";
import { categories } from "../schema";
import type { Category, CategoryType } from "../types";

export async function listCategories(type?: CategoryType): Promise<Category[]> {
  const rows = await db
    .select()
    .from(categories)
    .where(type ? eq(categories.type, type) : undefined)
    .orderBy(asc(categories.sort), asc(categories.id));
  return rows as Category[];
}

export async function createCategory(input: {
  name: string;
  type: CategoryType;
  parentId?: number | null;
  icon?: string;
  color?: string;
  keywords?: string;
}): Promise<void> {
  await db.insert(categories).values({
    name: input.name,
    type: input.type,
    parentId: input.parentId ?? null,
    icon: input.icon ?? "🧾",
    color: input.color ?? "#64748b",
    keywords: input.keywords ?? "",
  });
}

export async function updateCategory(
  id: number,
  patch: Partial<Pick<Category, "name" | "icon" | "color" | "sort" | "keywords" | "parentId">>,
): Promise<void> {
  await db.update(categories).set(patch).where(eq(categories.id, id));
}

export async function deleteCategory(id: number): Promise<boolean> {
  // 系统分类或被交易引用的分类不可删
  const { sqlite } = await import("../index");
  const n =
    sqlite.getFirstSync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM transactions WHERE category_id = ? AND deleted_at IS NULL",
      [id],
    )?.n ?? 0;
  const cat = sqlite.getFirstSync<{ is_system: number }>("SELECT is_system FROM categories WHERE id = ?", [id]);
  if (n > 0 || cat?.is_system) return false;
  await db.delete(categories).where(eq(categories.id, id));
  return true;
}
