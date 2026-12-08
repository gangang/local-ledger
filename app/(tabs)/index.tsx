import React, { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MonthSwitcher } from "@/components/MonthSwitcher";
import { MonthPickerModal } from "@/components/MonthPickerModal";
import { TxRow } from "@/components/TxRow";
import { listByMonth, monthSummary } from "@/db/repo/transactions";
import { getBudgetStatuses } from "@/db/repo/budgets";
import { useDataVersion } from "@/lib/dataVersion";
import { formatCents, formatWithCommas } from "@/lib/money";
import { dateLabelCN, thisMonth } from "@/lib/date";
import type { DayGroup, MonthSummary } from "@/db/types";
import type { BudgetStatus } from "@/db/repo/budgets";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const version = useDataVersion((s) => s.version);
  const [month, setMonth] = useState(thisMonth());
  const [summary, setSummary] = useState<MonthSummary>({ incomeCents: 0, expenseCents: 0, transferOutCents: 0, balanceCents: 0 });
  const [groups, setGroups] = useState<DayGroup[]>([]);
  const [budgets, setBudgets] = useState<BudgetStatus[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [pickerVisible, setPickerVisible] = useState(false);

  const load = useCallback(async () => {
    const [s, g, b] = await Promise.all([monthSummary(month), listByMonth(month), getBudgetStatuses(month)]);
    setSummary(s);
    setGroups(g);
    setBudgets(b);
  }, [month]);

  useEffect(() => {
    load();
  }, [load, version]);

  const totalBudget = budgets.find((b) => b.categoryId === null) ?? null;
  const overBudget = totalBudget && totalBudget.pct >= 100;

  return (
    <View className="flex-1 bg-canvas dark:bg-slate-900" style={{ paddingTop: insets.top + 8 }}>
      <View className="px-5">
        <MonthSwitcher month={month} onChange={setMonth} onPressLabel={() => setPickerVisible(true)} />
        {/* 概览卡：白底大数字，收入支出用细线分隔 */}
        <View className="mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-xs text-muted">本月结余</Text>
          <Text className="mt-1.5 text-[30px] font-medium tracking-tight text-ink tabular-nums dark:text-slate-100">
            ¥{formatWithCommas(summary.balanceCents)}
          </Text>
          <View className="my-4 h-px bg-line dark:bg-slate-700" />
          <View className="flex-row">
            <View className="flex-1">
              <Text className="text-xs text-muted">收入</Text>
              <Text className="mt-1 text-base font-medium text-income tabular-nums">{formatCents(summary.incomeCents)}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-xs text-muted">支出</Text>
              <Text className="mt-1 text-base font-medium text-ink tabular-nums dark:text-slate-100">{formatCents(summary.expenseCents)}</Text>
            </View>
          </View>
        </View>

        {/* 总预算进度（仅设置过时显示） */}
        {totalBudget && (
          <Pressable onPress={() => router.push("/settings/budgets")} className="mt-3 rounded-card bg-white p-4 dark:bg-slate-800">
            <View className="flex-row items-center justify-between">
              <Text className="text-sm text-ink-soft dark:text-slate-300">本月预算 ¥{formatCents(totalBudget.amountCents)}</Text>
              <Text className={`text-sm font-medium ${overBudget ? "text-expense" : "text-ink dark:text-slate-200"}`}>
                {totalBudget.pct}%
              </Text>
            </View>
            <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-line dark:bg-slate-700">
              <View
                className={`h-full rounded-full ${overBudget ? "bg-expense" : "bg-brand"}`}
                style={{ width: `${Math.min(100, Math.max(2, totalBudget.pct))}%` }}
              />
            </View>
            {overBudget && <Text className="mt-2 text-xs text-expense">本月预算已超支</Text>}
          </Pressable>
        )}
      </View>

      <FlatList
        className="mt-5 flex-1"
        data={groups}
        keyExtractor={(g) => g.date}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListEmptyComponent={
          <View className="items-center py-20">
            <Text className="text-4xl">🍃</Text>
            <Text className="mt-4 text-sm text-muted">本月还没有记录，点下方 + 记一笔</Text>
          </View>
        }
        renderItem={({ item: g }) => (
          <View className="mb-4 px-5">
            {/* 按日分组：轻量文字标题，不再用灰底色块 */}
            <View className="mb-1 flex-row items-center justify-between px-1">
              <Text className="text-xs text-muted">{dateLabelCN(g.date)}</Text>
              <Text className="text-[11px] text-muted">
                {g.incomeCents > 0 && <Text className="text-income">收 {formatCents(g.incomeCents)}  </Text>}
                {g.expenseCents > 0 && <Text>支 {formatCents(g.expenseCents)}</Text>}
              </Text>
            </View>
            <View className="rounded-card bg-white px-3 dark:bg-slate-800">
              {g.items.map((tx, i) => (
                <View key={tx.id}>
                  {i > 0 && <View className="ml-14 h-px bg-line dark:bg-slate-700" />}
                  <TxRow tx={tx} onPress={() => router.push(`/tx/${tx.id}`)} />
                </View>
              ))}
            </View>
          </View>
        )}
        contentContainerStyle={{ paddingBottom: 120 }}
      />

      <MonthPickerModal
        visible={pickerVisible}
        month={month}
        onSelect={(m) => {
          setMonth(m);
          setPickerVisible(false);
        }}
        onCancel={() => setPickerVisible(false)}
      />
    </View>
  );
}
