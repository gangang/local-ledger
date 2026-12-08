import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import { getBudgetStatuses, upsertBudget, type BudgetStatus } from "@/db/repo/budgets";
import { listCategories } from "@/db/repo/categories";
import { bumpDataVersion } from "@/lib/dataVersion";
import { formatCents, toCents, centsToInput } from "@/lib/money";
import { thisMonth } from "@/lib/date";
import type { Category } from "@/db/types";

export default function BudgetsScreen() {
  const month = thisMonth();
  const [statuses, setStatuses] = useState<BudgetStatus[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [editing, setEditing] = useState<{ key: string; current: number } | null>(null);
  const [input, setInput] = useState("");

  const load = useCallback(async () => {
    const [s, c] = await Promise.all([getBudgetStatuses(month), listCategories("expense")]);
    setStatuses(s);
    setCats(c);
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    async (categoryId: number | null, amountCents: number) => {
      await upsertBudget(categoryId, month, amountCents);
      setEditing(null);
      setInput("");
      bumpDataVersion();
      load();
    },
    [month, load],
  );

  const total = statuses.find((s) => s.categoryId === null);

  const rows: Array<{ key: string; categoryId: number | null; label: string; icon: string }> = [
    { key: "total", categoryId: null, label: "总预算", icon: "📊" },
    ...cats.map((c) => ({ key: String(c.id), categoryId: c.id, label: c.name, icon: c.icon })),
  ];

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-slate-900" edges={["top"]}>
      <Stack.Screen options={{ headerShown: true, title: "预算设置", headerBackTitle: "返回" }} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 }}>
        <Text className="mb-3 text-xs leading-5 text-muted">为 {month} 设置月度预算，已用金额实时更新</Text>
        {rows.map((r) => {
          const s = statuses.find((st) => st.categoryId === r.categoryId);
          const isEditing = editing?.key === r.key;
          const pct = s && s.amountCents > 0 ? s.pct : 0;
          const over = pct >= 100;
          return (
            <View key={r.key} className="mb-2.5 rounded-card bg-white p-5 dark:bg-slate-800">
              <View className="flex-row items-center justify-between">
                <Text className="text-[15px] font-medium text-ink dark:text-slate-100">
                  {r.icon} {r.label}
                </Text>
                <Pressable
                  onPress={() => {
                    setEditing({ key: r.key, current: s?.amountCents ?? 0 });
                    setInput(centsToInput(s?.amountCents ?? 0));
                  }}
                >
                  <Text className="text-xs text-brand">{isEditing ? "取消" : s ? "修改" : "设置"}</Text>
                </Pressable>
              </View>
              {s ? (
                <>
                  <Text className="mt-2 text-xs text-muted">
                    已用 ¥{formatCents(s.spentCents)} / ¥{formatCents(s.amountCents)}
                    {over ? " · 已超支" : ""}
                  </Text>
                  <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-line dark:bg-slate-700">
                    <View className={`h-full rounded-full ${over ? "bg-expense" : "bg-brand"}`} style={{ width: `${Math.min(100, Math.max(2, pct))}%` }} />
                  </View>
                </>
              ) : (
                <Text className="mt-2 text-xs text-muted">未设置</Text>
              )}
              {isEditing && (
                <View className="mt-4 flex-row items-center gap-2">
                  <TextInput
                    className="flex-1 rounded-xl bg-canvas px-4 py-2.5 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
                    placeholder="预算金额（元）"
                    placeholderTextColor="#94a3b8"
                    value={input}
                    onChangeText={setInput}
                    keyboardType="decimal-pad"
                    autoFocus
                  />
                  <Pressable
                    onPress={() => {
                      const cents = toCents(input);
                      if (cents != null && cents > 0) save(r.categoryId, cents);
                    }}
                    className="rounded-xl bg-brand px-4 py-2.5"
                  >
                    <Text className="text-sm font-medium text-white">保存</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
        {total && total.pct >= 100 && (
          <Text className="mt-3 text-center text-xs text-expense">⚠️ 本月总预算已超支，注意控制消费</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
