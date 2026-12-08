import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BarChart, LineChart, PieChart } from "react-native-gifted-charts";
import { MonthSwitcher } from "@/components/MonthSwitcher";
import { MonthPickerModal } from "@/components/MonthPickerModal";
import { categoryBreakdown, dailyExpenseTrend, monthBarData, topTransactions } from "@/db/repo/stats";
import { useDataVersion } from "@/lib/dataVersion";
import { formatCents } from "@/lib/money";
import { addMonths, thisMonth } from "@/lib/date";
import type { CategorySlice } from "@/db/types";

const PIE_COLORS = ["#4f7cff", "#f97316", "#22c55e", "#ec4899", "#8b5cf6", "#06b6d4", "#f59e0b", "#ef4444"];

export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const version = useDataVersion((s) => s.version);
  const [month, setMonth] = useState(thisMonth());
  const [bars, setBars] = useState<{ month: string; incomeCents: number; expenseCents: number }[]>([]);
  const [slices, setSlices] = useState<CategorySlice[]>([]);
  const [trend, setTrend] = useState<{ date: string; expenseCents: number }[]>([]);
  const [top, setTop] = useState<Array<{ id: number; amountCents: number; note: string; date: string; categoryName: string | null; categoryIcon: string | null }>>([]);
  const [selectedSlice, setSelectedSlice] = useState<CategorySlice | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);

  const load = useCallback(async () => {
    const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
    const [b, s, t, tp] = await Promise.all([
      monthBarData(months),
      categoryBreakdown(month, "expense"),
      dailyExpenseTrend(30),
      topTransactions(month, "expense", 10),
    ]);
    setBars(b);
    setSlices(s);
    setTrend(t);
    setTop(tp);
    setSelectedSlice(null);
  }, [month]);

  useEffect(() => {
    load();
  }, [load, version]);

  const barData = bars.map((b, i) => ({
    value: b.expenseCents / 100,
    label: b.month.slice(5) + "月",
    frontColor: i === bars.length - 1 ? "#4f7cff" : "#dbe4ff",
    spacing: 10,
  }));

  const pieData = slices.slice(0, 8).map((s, i) => ({
    value: s.amountCents,
    color: PIE_COLORS[i % PIE_COLORS.length],
    text: `${s.pct}%`,
    onPress: () => setSelectedSlice(selectedSlice?.categoryId === s.categoryId ? null : s),
  }));

  const lineData = trend.map((d) => ({ value: d.expenseCents / 100 }));

  return (
    <View className="flex-1 bg-canvas dark:bg-slate-900" style={{ paddingTop: insets.top + 8 }}>
      {/* 固定头部：月份切换不跟随页面滚动 */}
      <View className="border-b border-line bg-canvas pb-2 dark:border-slate-700 dark:bg-slate-900">
        <View className="px-5">
          <MonthSwitcher month={month} onChange={setMonth} onPressLabel={() => setPickerVisible(true)} />
        </View>
      </View>

      <MonthPickerModal
        visible={pickerVisible}
        month={month}
        onSelect={(m) => {
          setMonth(m);
          setPickerVisible(false);
        }}
        onCancel={() => setPickerVisible(false)}
      />

      <ScrollView className="flex-1" contentContainerStyle={{ paddingTop: 4, paddingBottom: 130 }}>
        {/* 近 6 月支出 */}
        <View className="mx-5 mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">近 6 个月支出</Text>
          <Text className="mt-1 text-xs text-muted">对比每月支出变化</Text>
          {barData.some((b) => b.value > 0) ? (
            <View className="mt-5">
              <BarChart
                data={barData}
                barWidth={22}
                height={160}
                noOfSections={3}
                yAxisThickness={0}
                xAxisThickness={0}
                yAxisTextStyle={{ color: "#cbd5e1", fontSize: 10 }}
                xAxisLabelTextStyle={{ color: "#94a3b8", fontSize: 10 }}
                isAnimated
              />
            </View>
          ) : (
            <Text className="py-10 text-center text-xs text-muted">暂无数据</Text>
          )}
        </View>

        {/* 分类占比 */}
        <View className="mx-5 mt-3 rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">支出分类占比</Text>
          {pieData.length > 0 ? (
            <View className="mt-4 flex-row items-center">
              <PieChart
                data={pieData}
                donut
                radius={70}
                innerRadius={46}
                centerLabelComponent={() => (
                  <View className="items-center">
                    <Text className="text-[10px] text-muted">{selectedSlice ? selectedSlice.name : "总计"}</Text>
                    <Text className="mt-0.5 text-xs font-medium text-ink dark:text-slate-100">
                      {formatCents(selectedSlice ? selectedSlice.amountCents : slices.reduce((a, b) => a + b.amountCents, 0))}
                    </Text>
                  </View>
                )}
              />
              <View className="ml-4 flex-1 gap-2.5">
                {slices.slice(0, 8).map((s, i) => (
                  <View key={String(s.categoryId) + i} className="flex-row items-center">
                    <View className="mr-2 h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    <Text className="flex-1 text-xs text-ink-soft dark:text-slate-300">
                      {s.icon} {s.name}
                    </Text>
                    <Text className="text-xs tabular-nums text-muted">{s.pct}%</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <Text className="py-10 text-center text-xs text-muted">本月暂无支出</Text>
          )}
        </View>

        {/* 近 30 天趋势 */}
        <View className="mx-5 mt-3 rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">近 30 天支出趋势</Text>
          {trend.some((d) => d.expenseCents > 0) ? (
            <View className="mt-4 items-center">
              <LineChart
                data={lineData}
                height={140}
                width={300}
                curved
                areaChart
                startFillColor="#4f7cff33"
                endFillColor="#4f7cff05"
                color="#4f7cff"
                thickness={2}
                hideDataPoints
                yAxisThickness={0}
                xAxisThickness={0}
                yAxisTextStyle={{ color: "#cbd5e1", fontSize: 10 }}
                xAxisLabelTextStyle={{ color: "#cbd5e1", fontSize: 9 }}
                rulesType="solid"
                rulesColor="#f5f7fb"
                isAnimated
              />
            </View>
          ) : (
            <Text className="py-10 text-center text-xs text-muted">暂无数据</Text>
          )}
        </View>

        {/* TOP 消费 */}
        <View className="mx-5 mt-3 rounded-card bg-white px-5 py-4 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">本月 TOP 消费</Text>
          {top.length === 0 ? (
            <Text className="py-8 text-center text-xs text-muted">暂无数据</Text>
          ) : (
            top.map((t, i) => (
              <View key={t.id} className="flex-row items-center py-3">
                <Text className="mr-3 w-5 text-center text-sm font-medium text-muted">{i + 1}</Text>
                <Text className="mr-3 text-xl">{t.categoryIcon ?? "🧾"}</Text>
                <View className="flex-1">
                  <Text className="text-[13px] text-ink dark:text-slate-100">{t.note || t.categoryName || "未分类"}</Text>
                  <Text className="mt-0.5 text-[11px] text-muted">{t.date}</Text>
                </View>
                <Text className="text-sm font-medium tabular-nums text-ink dark:text-slate-100">
                  {formatCents(t.amountCents)}
                </Text>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </View>
  );
}
