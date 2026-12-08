import React from "react";
import { Modal, Pressable, Text, View } from "react-native";

export interface ConfirmModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** 与页面风格一致的确认弹窗：浅色留白、白底圆角卡片、品牌色按钮 */
export function ConfirmModal({
  visible,
  title,
  message,
  confirmText = "确定",
  cancelText = "取消",
  destructive = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View className="flex-1 items-center justify-center bg-black/40 px-8">
        <View className="w-full max-w-[340px] rounded-card bg-white p-6 dark:bg-slate-800">
          <Text className="text-[17px] font-medium text-ink dark:text-slate-100">{title}</Text>
          <Text className="mt-3 text-[13px] leading-5 text-ink-soft dark:text-slate-300">{message}</Text>
          <View className="mt-6 flex-row gap-2.5">
            <Pressable
              onPress={onCancel}
              className="flex-1 rounded-xl bg-line py-3 dark:bg-slate-700"
            >
              <Text className="text-center text-sm font-medium text-ink-soft dark:text-slate-200">{cancelText}</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              className={`flex-1 rounded-xl py-3 ${destructive ? "bg-expense" : "bg-brand"}`}
            >
              <Text className="text-center text-sm font-medium text-white">{confirmText}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
