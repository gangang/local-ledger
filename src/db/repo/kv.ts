import { eq } from "drizzle-orm";
import { db } from "../index";
import { kv } from "../schema";

export async function getKV(key: string): Promise<string | null> {
  const rows = await db.select().from(kv).where(eq(kv.key, key));
  return rows[0]?.value ?? null;
}

export async function setKV(key: string, value: string): Promise<void> {
  await db
    .insert(kv)
    .values({ key, value })
    .onConflictDoUpdate({ target: kv.key, set: { value } });
}

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  const v = await getKV(key);
  if (v == null) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

export async function setJSON(key: string, value: unknown): Promise<void> {
  await setKV(key, JSON.stringify(value));
}
