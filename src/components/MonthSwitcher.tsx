import { Pressable, Text, View } from "react-native";
import { monthLabelCN } from "@/lib/date";

export function MonthSwitcher({
  month,
  onChange,
  onPressLabel,
}: {
  month: string;
  onChange: (m: string) => void;
  onPressLabel?: () => void;
}) {
  return (
    <View className="flex-row items-center justify-center gap-2 py-1">
      <Pressable
        onPress={() => onChange(shift(month, -1))}
        hitSlop={12}
        className="h-8 w-8 items-center justify-center rounded-full bg-white dark:bg-slate-800"
      >
        <Text className="text-lg text-ink-soft dark:text-slate-300">‹</Text>
      </Pressable>
      <Pressable onPress={onPressLabel} hitSlop={8} disabled={!onPressLabel}>
        <View className="min-w-[104px] items-center">
          <Text className="text-center text-base font-medium text-ink dark:text-slate-100">{monthLabelCN(month)}</Text>
          {onPressLabel && (
            <View className="mt-0.5 h-[2px] w-8 rounded-full bg-brand" />
          )}
        </View>
      </Pressable>
      <Pressable
        onPress={() => onChange(shift(month, 1))}
        hitSlop={12}
        className="h-8 w-8 items-center justify-center rounded-full bg-white dark:bg-slate-800"
      >
        <Text className="text-lg text-ink-soft dark:text-slate-300">›</Text>
      </Pressable>
    </View>
  );
}

function shift(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
