import React, { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, SectionList, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import { createCategory, deleteCategory, listCategories } from "@/db/repo/categories";
import { bumpDataVersion } from "@/lib/dataVersion";
import { softTint } from "@/lib/color";
import type { Category, CategoryType } from "@/db/types";

const ICON_PRESETS = ["🍜", "🚇", "🛍️", "🧻", "🏠", "🎮", "💊", "📚", "✈️", "🐱", "🎁", "🧾", "☕", "💇", "💰", "🎉", "📈", "💼", "🧧", "🪙"];

export default function CategoriesScreen() {
  const [cats, setCats] = useState<Category[]>([]);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🧾");
  const [type, setType] = useState<CategoryType>("expense");
  const [keywords, setKeywords] = useState("");

  const load = useCallback(() => listCategories().then(setCats), []);
  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = useCallback(async () => {
    if (!name.trim()) return;
    await createCategory({ name: name.trim(), type, icon, keywords: keywords.trim() });
    setName("");
    setKeywords("");
    bumpDataVersion();
    load();
  }, [name, type, icon, keywords, load]);

  const handleDelete = useCallback(
    (c: Category) => {
      Alert.alert(`删除「${c.name}」？`, undefined, [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: async () => {
            const ok = await deleteCategory(c.id);
            if (!ok) Alert.alert("无法删除", "系统分类或已被交易使用的分类不可删除");
            bumpDataVersion();
            load();
          },
        },
      ]);
    },
    [load],
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-slate-900" edges={["top"]}>
      <Stack.Screen options={{ headerShown: true, title: "分类管理", headerBackTitle: "返回" }} />
      <SectionList
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 }}
        sections={[
          { title: "支出分类", data: cats.filter((c) => c.type === "expense") },
          { title: "收入分类", data: cats.filter((c) => c.type === "income") },
        ]}
        keyExtractor={(c) => String(c.id)}
        renderSectionHeader={({ section }) => (
          <Text className="mb-2 mt-4 text-xs text-muted">{section.title}</Text>
        )}
        renderItem={({ item: c }) => (
          <Pressable onLongPress={() => handleDelete(c)} className="mb-2 flex-row items-center rounded-card bg-white px-4 py-3.5 dark:bg-slate-800">
            <View
              className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: softTint(c.color) }}
            >
              <Text className="text-xl">{c.icon}</Text>
            </View>
            <View className="flex-1">
              <Text className="text-[15px] text-ink dark:text-slate-100">
                {c.name}
                {c.isSystem ? <Text className="ml-1 text-xs text-muted"> · 系统</Text> : null}
              </Text>
              {c.keywords ? <Text numberOfLines={1} className="mt-1 text-xs text-muted">{c.keywords}</Text> : null}
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <View className="mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <Text className="text-[15px] font-medium text-ink dark:text-slate-100">新增分类</Text>
            <View className="mt-3 flex-row gap-2">
              {(["expense", "income"] as CategoryType[]).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setType(t)}
                  className={`rounded-full px-4 py-2 ${type === t ? "bg-brand" : "bg-canvas dark:bg-slate-700"}`}
                >
                  <Text className={`text-xs ${type === t ? "text-white" : "text-ink-soft dark:text-slate-300"}`}>{t === "expense" ? "支出" : "收入"}</Text>
                </Pressable>
              ))}
            </View>
            <View className="mt-3 flex-row flex-wrap gap-2">
              {ICON_PRESETS.map((i) => (
                <Pressable
                  key={i}
                  onPress={() => setIcon(i)}
                  className={`h-10 w-10 items-center justify-center rounded-xl ${icon === i ? "bg-brand-soft dark:bg-slate-700" : "bg-canvas dark:bg-slate-700"}`}
                >
                  <Text className="text-lg">{i}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
              placeholder="分类名称"
              placeholderTextColor="#94a3b8"
              value={name}
              onChangeText={setName}
            />
            <TextInput
              className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
              placeholder="AI 关键词（逗号分隔，帮助 AI 识别，可选）"
              placeholderTextColor="#94a3b8"
              value={keywords}
              onChangeText={setKeywords}
            />
            <Pressable onPress={handleAdd} disabled={!name.trim()} className="mt-4 items-center rounded-2xl bg-brand py-3 disabled:bg-line">
              <Text className="text-sm font-medium text-white">添加分类</Text>
            </Pressable>
            <Text className="mt-3 text-center text-[11px] text-muted">长按分类可删除</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
