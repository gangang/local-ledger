import React, { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { pad2 } from "@/lib/date";

export interface MonthPickerModalProps {
  visible: boolean;
  month: string; // 当前 'YYYY-MM'
  onSelect: (month: string) => void;
  onCancel: () => void;
}

/** 与页面风格一致的月份选择器：年份可前后翻，12 个月网格点选 */
export function MonthPickerModal({ visible, month, onSelect, onCancel }: MonthPickerModalProps) {
  const [y, m] = month.split("-").map(Number);
  const [year, setYear] = useState(y);

  // 每次打开时把年份同步到当前选中月
  useEffect(() => {
    if (visible) setYear(y);
  }, [visible, y]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/40 px-8">
        <View className="w-full max-w-[340px] rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-center text-[16px] font-medium text-ink dark:text-slate-100">选择月份</Text>

          {/* 年份切换 */}
          <View className="mt-4 flex-row items-center justify-between">
            <Pressable
              onPress={() => setYear((v) => v - 1)}
              hitSlop={10}
              className="h-9 w-9 items-center justify-center rounded-full bg-line dark:bg-slate-700"
            >
              <Text className="text-xl leading-none text-ink-soft dark:text-slate-300">‹</Text>
            </Pressable>
            <Text className="text-[17px] font-medium tabular-nums text-ink dark:text-slate-100">{year} 年</Text>
            <Pressable
              onPress={() => setYear((v) => v + 1)}
              hitSlop={10}
              className="h-9 w-9 items-center justify-center rounded-full bg-line dark:bg-slate-700"
            >
              <Text className="text-xl leading-none text-ink-soft dark:text-slate-300">›</Text>
            </Pressable>
          </View>

          {/* 12 个月网格 */}
          <View className="mt-4 flex-row flex-wrap">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => {
              const selected = year === y && mm === m;
              return (
                <Pressable
                  key={mm}
                  onPress={() => onSelect(`${year}-${pad2(mm)}`)}
                  className="w-1/4 items-center justify-center py-1.5"
                >
                  <View
                    className={`h-11 w-16 items-center justify-center rounded-xl ${
                      selected ? "bg-brand" : "bg-canvas dark:bg-slate-700"
                    }`}
                  >
                    <Text
                      className={`text-sm font-medium ${
                        selected ? "text-white" : "text-ink-soft dark:text-slate-300"
                      }`}
                    >
                      {mm}月
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* 底部快捷操作 */}
          <View className="mt-4 flex-row gap-2.5">
            <Pressable onPress={onCancel} className="flex-1 rounded-xl bg-line py-3 dark:bg-slate-700">
              <Text className="text-center text-sm font-medium text-ink-soft dark:text-slate-200">取消</Text>
            </Pressable>
            <Pressable
              onPress={() => onSelect(`${new Date().getFullYear()}-${pad2(new Date().getMonth() + 1)}`)}
              className="flex-1 rounded-xl bg-brand py-3"
            >
              <Text className="text-center text-sm font-medium text-white">回到本月</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
