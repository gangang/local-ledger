import React, { useEffect } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAiStore } from "@/ai/useAiStore";
import { seedSampleTransactions } from "@/db/sample";
import { bumpDataVersion } from "@/lib/dataVersion";

const ITEMS: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string; route: string; desc: string }> = [
  { icon: "wallet", label: "账户管理", route: "/settings/accounts", desc: "现金/银行卡/支付宝等" },
  { icon: "grid", label: "分类管理", route: "/settings/categories", desc: "自定义收支分类与关键词" },
  { icon: "speedometer", label: "预算设置", route: "/settings/budgets", desc: "月度总预算与分类预算" },
  { icon: "cube", label: "AI 模型管理", route: "/settings/models", desc: "下载/切换端侧模型" },
  { icon: "mic", label: "语音模型管理", route: "/settings/voice-models", desc: "下载/切换 Whisper 离线模型" },
  { icon: "download", label: "数据导出与备份", route: "/settings/export", desc: "CSV 导出 / JSON 备份恢复" },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { kind, providerName, ocrReady, refresh } = useAiStore();

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <ScrollView
      className="flex-1 bg-canvas dark:bg-slate-900"
      style={{ paddingTop: insets.top + 12 }}
      contentContainerStyle={{ paddingBottom: 130 }}
    >
      <Text className="px-5 text-2xl font-medium text-ink dark:text-slate-100">我的</Text>

      {/* AI 状态卡 */}
      <View className="mx-5 mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
        <View className="flex-row items-center justify-between">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">AI 状态</Text>
          <Pressable onPress={refresh}>
            <Text className="text-xs text-brand">刷新</Text>
          </Pressable>
        </View>
        <View className="mt-3 gap-2">
          <Text className="text-xs leading-5 text-ink-soft dark:text-slate-400">
            智能解析：{kind === "on-device" ? "🟢 端侧模型" : kind === "lan" ? "🟡 局域网 Ollama (dev)" : "⚪ 规则解析（未配置模型）"}
            {" · "}
            {providerName}
          </Text>
          <Text className="text-xs leading-5 text-ink-soft dark:text-slate-400">
            票据识别：{ocrReady ? "🟢 就绪（本地识别）" : "⚪ 原生组件未链接"}
          </Text>
        </View>
        {kind === "none" && (
          <Pressable onPress={() => router.push("/settings/models")} className="mt-3 self-start rounded-full bg-brand px-3 py-1.5">
            <Text className="text-xs font-medium text-white">去下载端侧模型 →</Text>
          </Pressable>
        )}
      </View>

      {/* 功能列表 */}
      <View className="mx-5 mt-4 gap-2">
        {ITEMS.map((item) => (
          <Pressable
            key={item.route}
            onPress={() => router.push(item.route as never)}
            className="flex-row items-center rounded-card bg-white px-4 py-3.5 dark:bg-slate-800"
          >
            <View className="mr-3 h-9 w-9 items-center justify-center rounded-xl bg-brand-soft dark:bg-slate-700">
              <Ionicons name={item.icon} size={18} color="#4f7cff" />
            </View>
            <View className="flex-1">
              <Text className="text-[15px] text-ink dark:text-slate-100">{item.label}</Text>
              <Text className="mt-1 text-xs text-muted">{item.desc}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
          </Pressable>
        ))}
      </View>

      {/* dev 工具 */}
      {__DEV__ && (
        <Pressable
          onPress={() =>
            Alert.alert("塞入样例数据？", "将生成约 3 个月 90+ 笔样例交易", [
              { text: "取消", style: "cancel" },
              {
                text: "确定",
                onPress: async () => {
                  const n = await seedSampleTransactions();
                  bumpDataVersion();
                  Alert.alert("完成", `已插入 ${n} 笔样例`);
                },
              },
            ])
          }
          className="mx-5 mt-4 items-center rounded-xl border border-dashed border-slate-300 py-3 dark:border-slate-600"
        >
          <Text className="text-xs text-muted">[DEV] 塞入样例数据</Text>
        </Pressable>
      )}

      {/* 关于 */}
      <View className="mx-5 mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
        <Text className="text-[15px] font-medium text-ink dark:text-slate-100">关于</Text>
        <Text className="mt-2 text-xs leading-5 text-muted">
          本地记账 v1.0.0 · 纯本地应用{"\n"}
          所有账本数据仅存储在你的设备上，AI（模型推理与票据识别）均在设备本地完成，不会上传任何数据。
        </Text>
      </View>
    </ScrollView>
  );
}
