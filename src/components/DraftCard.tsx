import { Pressable, Text, View } from "react-native";
import type { DraftTransaction } from "@/db/types";
import { formatCents } from "@/lib/money";
import { dateLabelCN } from "@/lib/date";

/** AI/OCR 解析出的草稿卡片：用户确认后才入账 */
export function DraftCard({
  draft,
  categoryName,
  accountName,
  onConfirm,
  onCancel,
  onEdit,
}: {
  draft: DraftTransaction;
  categoryName: string | null;
  accountName: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  onEdit?: () => void;
}) {
  const low = draft.confidence < 60;
  return (
    <View className="rounded-card bg-white p-4 dark:bg-slate-800">
      <View className="flex-row items-center justify-between">
        <Text className="text-xs text-muted">
          {draft.source === "ocr" ? "票据识别" : "AI 解析"} · 置信度 {draft.confidence}%
        </Text>
        <Text className={`text-xs font-medium ${low ? "text-expense" : "text-income"}`}>
          {low ? "请核对" : draft.confidence === 0 ? "未能解析" : "解析成功"}
        </Text>
      </View>
      <View className="mt-3 flex-row items-center justify-between">
        <View className="flex-1">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">
            {categoryName ?? "未分类"} {draft.note ? `· ${draft.note}` : ""}
          </Text>
          <Text className="mt-1 text-xs text-muted">
            {draft.date ? dateLabelCN(draft.date) : "今天"} {accountName ? `· ${accountName}` : ""}
          </Text>
          {draft.amountCents == null && (
            <Text className="mt-1 text-xs text-expense">未能识别金额，请手动补充</Text>
          )}
        </View>
        <Text className="text-xl font-medium tabular-nums text-ink dark:text-slate-100">
          {draft.amountCents != null ? formatCents(draft.amountCents) : "—"}
        </Text>
      </View>
      <View className="mt-4 flex-row justify-end gap-2">
        <Pressable onPress={onCancel} className="rounded-full bg-canvas px-4 py-2 dark:bg-slate-700">
          <Text className="text-sm text-ink-soft dark:text-slate-300">取消</Text>
        </Pressable>
        {onEdit && (
          <Pressable onPress={onEdit} className="rounded-full bg-canvas px-4 py-2 dark:bg-slate-700">
            <Text className="text-sm text-ink-soft dark:text-slate-300">去修改</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onConfirm}
          disabled={draft.amountCents == null}
          className={`rounded-full px-4 py-2 ${draft.amountCents == null ? "bg-line" : "bg-brand"}`}
        >
          <Text className={`text-sm font-medium ${draft.amountCents == null ? "text-muted" : "text-white"}`}>
            确认入账
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
