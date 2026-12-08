import React, { useCallback, useEffect, useState } from "react";
import { Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, Stack } from "expo-router";
import { accountBalanceCents, createAccount, deleteAccount, listAccounts } from "@/db/repo/accounts";
import { bumpDataVersion } from "@/lib/dataVersion";
import { formatCents, toCents } from "@/lib/money";
import type { Account } from "@/db/types";

const TYPES: Array<{ key: string; label: string; icon: string }> = [
  { key: "cash", label: "现金", icon: "💵" },
  { key: "bank", label: "银行卡", icon: "🏦" },
  { key: "credit", label: "信用卡", icon: "💳" },
  { key: "alipay", label: "支付宝", icon: "💙" },
  { key: "wechat", label: "微信", icon: "💚" },
  { key: "virtual", label: "虚拟账户", icon: "👛" },
];

export default function AccountsScreen() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [name, setName] = useState("");
  const [typeKey, setTypeKey] = useState("cash");
  const [initial, setInitial] = useState("");

  const load = useCallback(() => listAccounts(true).then(setAccounts), []);
  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = useCallback(async () => {
    if (!name.trim()) return;
    const cents = initial ? toCents(initial) : 0;
    await createAccount({
      name: name.trim(),
      type: typeKey,
      initialBalanceCents: cents ?? 0,
      icon: TYPES.find((t) => t.key === typeKey)?.icon ?? "💳",
    });
    setName("");
    setInitial("");
    bumpDataVersion();
    load();
  }, [name, typeKey, initial, load]);

  const handleDelete = useCallback(
    (a: Account) => {
      Alert.alert(`删除「${a.name}」？`, "若有交易记录，账户将被归档而非删除", [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: async () => {
            await deleteAccount(a.id);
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
      <Stack.Screen options={{ headerShown: true, title: "账户管理", headerBackTitle: "返回" }} />
      <FlatList
        data={accounts}
        keyExtractor={(a) => String(a.id)}
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 }}
        ItemSeparatorComponent={() => <View className="h-2" />}
        ListFooterComponent={
          <View className="mt-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <Text className="text-[15px] font-medium text-ink dark:text-slate-100">新增账户</Text>
            <TextInput
              className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
              placeholder="账户名称"
              placeholderTextColor="#94a3b8"
              value={name}
              onChangeText={setName}
            />
            <View className="mt-3 flex-row flex-wrap gap-2">
              {TYPES.map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => setTypeKey(t.key)}
                  className={`rounded-full px-3 py-2 ${typeKey === t.key ? "bg-brand" : "bg-canvas dark:bg-slate-700"}`}
                >
                  <Text className={`text-xs ${typeKey === t.key ? "text-white" : "text-ink-soft dark:text-slate-300"}`}>
                    {t.icon} {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
              placeholder="初始余额（如 1000.00）"
              placeholderTextColor="#94a3b8"
              value={initial}
              onChangeText={setInitial}
              keyboardType="decimal-pad"
            />
            <Pressable onPress={handleAdd} disabled={!name.trim()} className="mt-4 items-center rounded-2xl bg-brand py-3 disabled:bg-line">
              <Text className="text-sm font-medium text-white">添加账户</Text>
            </Pressable>
          </View>
        }
        renderItem={({ item: a }) => {
          const balance = a.initialBalanceCents + accountBalanceCents(a.id);
          return (
            <Pressable onLongPress={() => handleDelete(a)} className="flex-row items-center rounded-card bg-white px-4 py-4 dark:bg-slate-800">
              <View className="mr-3 h-11 w-11 items-center justify-center rounded-[14px] bg-canvas dark:bg-slate-700">
                <Text className="text-xl">{a.icon}</Text>
              </View>
              <View className="flex-1">
                <Text className="text-[15px] text-ink dark:text-slate-100">{a.name}</Text>
                {a.archived ? <Text className="mt-0.5 text-xs text-muted">已归档</Text> : null}
              </View>
              <Text className="text-[15px] font-medium tabular-nums text-ink dark:text-slate-100">¥{formatCents(balance)}</Text>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}
