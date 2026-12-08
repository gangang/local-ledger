import { Pressable, Text, View } from "react-native";
import type { TxWithNames } from "@/db/types";
import { formatCents } from "@/lib/money";
import { softTint, tintForName } from "@/lib/color";

export function TxRow({ tx, onPress }: { tx: TxWithNames; onPress?: () => void }) {
  const isExpense = tx.type === "expense";
  const isTransfer = tx.type === "transfer";
  const tint = softTint(tintForName(isTransfer ? null : tx.categoryName));
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center px-1 py-3 active:opacity-60"
    >
      <View
        className="mr-3 h-11 w-11 items-center justify-center rounded-[14px]"
        style={{ backgroundColor: tint }}
      >
        <Text className="text-xl">{tx.categoryIcon ?? (isTransfer ? "🔁" : "🧾")}</Text>
      </View>
      <View className="flex-1">
        <Text numberOfLines={1} className="text-[15px] font-medium text-ink dark:text-slate-100">
          {isTransfer ? `转账 · ${tx.accountName}` : tx.categoryName ?? "未分类"}
        </Text>
        <Text numberOfLines={1} className="mt-1 text-xs text-muted">
          {[tx.note, tx.accountName].filter(Boolean).join(" · ")}
          {tx.source === "ai_text" ? " · AI" : tx.source === "ocr" ? " · 票据" : ""}
        </Text>
      </View>
      <Text
        className={`text-[15px] font-medium tabular-nums ${
          isTransfer ? "text-muted" : isExpense ? "text-ink dark:text-slate-100" : "text-income"
        }`}
      >
        {isTransfer ? "" : isExpense ? "-" : "+"}
        {formatCents(tx.amountCents)}
      </Text>
    </Pressable>
  );
}
