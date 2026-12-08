import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAiStore } from "@/ai/useAiStore";
import { VoiceInputButton } from "@/components/VoiceInputButton";

type Action = { key: string; label: string; desc: string; icon: keyof typeof Ionicons.glyphMap; tint: string; bg: string };

const ACTIONS: Action[] = [
  { key: "chat", label: "智能记账", desc: "一句话记一笔", icon: "chatbubble-outline", tint: "#4f7cff", bg: "#eef2ff" },
  { key: "report", label: "消费洞察", desc: "生成月度报告", icon: "analytics-outline", tint: "#0ea5e9", bg: "#e8f6fd" },
  { key: "ocr", label: "票据识别", desc: "拍照识别账单", icon: "camera-outline", tint: "#f59e0b", bg: "#fff5e6" },
  { key: "models", label: "模型管理", desc: "下载 / 切换模型", icon: "cube-outline", tint: "#16a34a", bg: "#eafaef" },
];

export default function AiEntryScreen() {
  const insets = useSafeAreaInsets();
  const { kind, providerName, refresh } = useAiStore();
  const [input, setInput] = useState("");

  useEffect(() => {
    refresh();
  }, [refresh]);

  const send = () => {
    const q = input.trim();
    if (!q) return;
    router.push({ pathname: "/ai/chat", params: { q } });
  };

  const openAction = (key: string) => {
    if (key === "models") {
      router.push("/settings/models");
      return;
    }
    router.push({ pathname: "/ai/chat", params: { action: key } });
  };

  const badgeColor = kind === "on-device" ? "#16a34a" : kind === "lan" ? "#f59e0b" : "#94a3b8";

  return (
    <View className="flex-1 bg-canvas dark:bg-slate-900" style={{ paddingTop: insets.top + 8 }}>
      {/* 头部 */}
      <View className="flex-row items-center justify-between px-5 pb-2">
        <Text className="text-xl font-medium text-ink dark:text-slate-100">AI 助手</Text>
        <View className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-1.5 dark:bg-slate-800">
          <View className="h-2 w-2 rounded-full" style={{ backgroundColor: badgeColor }} />
          <Text className="text-xs text-muted dark:text-slate-300">{providerName}</Text>
        </View>
      </View>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20 }} keyboardShouldPersistTaps="handled">
        {/* 中央欢迎区 */}
        <View className="items-center pt-16 pb-8">
          <View
            className="h-16 w-16 items-center justify-center rounded-[22px]"
            style={{ backgroundColor: "#eef2ff" }}
          >
            <Ionicons name="sparkles" size={32} color="#4f7cff" />
          </View>
          <Text className="mt-5 text-[22px] font-medium text-ink dark:text-slate-100">有什么可以帮你？</Text>
          <Text className="mt-2 text-center text-sm leading-5 text-muted dark:text-slate-400">
            用一句话记账，或问问你的消费情况{`\n`}所有数据只在本地处理
          </Text>
        </View>

        {/* 输入框卡片 */}
        <View
          className="rounded-card bg-white p-3 dark:bg-slate-800"
          style={{
            shadowColor: "#0f172a",
            shadowOpacity: 0.06,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          }}
        >
          <TextInput
            className="min-h-[64px] text-sm leading-6 text-ink dark:text-slate-100"
            placeholder="试试：今天午餐吃火锅花了 128"
            placeholderTextColor="#94a3b8"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={send}
            returnKeyType="send"
            multiline
            textAlignVertical="top"
          />
          <View className="mt-2 flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <VoiceInputButton onText={setInput} size={32} />
              <View className="flex-row items-center gap-1">
                <Ionicons name="shield-checkmark-outline" size={14} color="#94a3b8" />
                <Text className="text-[11px] text-muted">纯本地 · 不上传</Text>
              </View>
            </View>
            <Pressable
              onPress={send}
              disabled={!input.trim()}
              className="h-9 w-9 items-center justify-center rounded-full bg-brand disabled:bg-line"
            >
              <Ionicons name="arrow-up" size={20} color="#fff" />
            </Pressable>
          </View>
        </View>

        {/* 功能按钮 */}
        <View className="mt-8 pb-4">
          <Text className="mb-3 text-xs font-medium uppercase tracking-wide text-muted">快捷功能</Text>
          <View className="flex-row flex-wrap gap-3">
            {ACTIONS.map((a) => (
              <Pressable
                key={a.key}
                onPress={() => openAction(a.key)}
                className="w-[48%] rounded-card bg-white p-4 active:opacity-70 dark:bg-slate-800"
                style={{
                  shadowColor: "#0f172a",
                  shadowOpacity: 0.05,
                  shadowRadius: 12,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 4,
                }}
              >
                <View className="h-10 w-10 items-center justify-center rounded-[13px]" style={{ backgroundColor: a.bg }}>
                  <Ionicons name={a.icon} size={21} color={a.tint} />
                </View>
                <Text className="mt-3 text-[15px] font-medium text-ink dark:text-slate-100">{a.label}</Text>
                <Text className="mt-0.5 text-xs text-muted dark:text-slate-400">{a.desc}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={{ height: 140 }} />
      </ScrollView>
    </View>
  );
}
