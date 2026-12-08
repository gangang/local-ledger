import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CategoryGrid } from "@/components/CategoryGrid";
import { getTransaction, softDeleteTransaction, updateTransaction } from "@/db/repo/transactions";
import { listCategories } from "@/db/repo/categories";
import { listAccounts } from "@/db/repo/accounts";
import { bumpDataVersion } from "@/lib/dataVersion";
import { toCents, centsToInput } from "@/lib/money";
import { fromDateStr, toDateStr, today } from "@/lib/date";
import type { Account, Category, TxType } from "@/db/types";

export default function EditTxScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const [amountStr, setAmountStr] = useState("");
  const [cats, setCats] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [type, setType] = useState<TxType>("expense");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [targetAccountId, setTargetAccountId] = useState<number | null>(null);
  const [datetime, setDatetime] = useState<string>("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [tx, c, a] = await Promise.all([
        getTransaction(Number(id)),
        listCategories(),
        listAccounts(),
      ]);
      if (tx) {
        setType(tx.type);
        setAmountStr(centsToInput(tx.amountCents));
        setCategoryId(tx.categoryId);
        setAccountId(tx.accountId);
        setTargetAccountId(tx.targetAccountId);
        setDatetime(tx.datetime);
        setNote(tx.note);
        setDate(tx.date);
      }
      setCats(c);
      setAccounts(a);
      setLoading(false);
    })();
  }, [id]);

  const visibleCats = useMemo(() => cats.filter((c) => c.type === type), [cats, type]);
  const amountCents = toCents(amountStr);
  const canSave =
    amountCents != null &&
    amountCents > 0 &&
    accountId != null &&
    (type !== "transfer" || (targetAccountId != null && targetAccountId !== accountId));

  const handleSave = useCallback(async () => {
    if (!canSave || amountCents == null || accountId == null || saving) return;
    setSaving(true);
    try {
      const timeMatch = datetime.match(/T(\d{2}:\d{2}:\d{2})/);
      await updateTransaction(Number(id), {
        type,
        amountCents,
        accountId,
        targetAccountId: type === "transfer" ? targetAccountId : null,
        categoryId: type === "transfer" ? null : categoryId,
        date,
        datetime: `${date}T${timeMatch?.[1] ?? "00:00:00"}`,
        note,
      });
      bumpDataVersion();
      router.back();
    } finally {
      setSaving(false);
    }
  }, [canSave, amountCents, accountId, targetAccountId, categoryId, date, datetime, note, type, id, saving]);

  const handleDelete = useCallback(() => {
    Alert.alert("删除这笔记录？", "删除后可在备份中找回", [
      { text: "取消", style: "cancel" },
      {
        text: "删除",
        style: "destructive",
        onPress: async () => {
          await softDeleteTransaction(Number(id));
          bumpDataVersion();
          router.back();
        },
      },
    ]);
  }, [id]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-canvas dark:bg-slate-900">
        <ActivityIndicator />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-canvas dark:bg-slate-900" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View className="flex-row items-center justify-between px-5 pt-3" style={{ marginTop: insets.top }}>
        <Pressable onPress={handleDelete} hitSlop={8}>
          <Text className="text-[15px] text-expense">删除</Text>
        </Pressable>
        <Text className="text-[15px] font-medium text-ink dark:text-slate-100">编辑记录</Text>
        <Pressable onPress={handleSave} disabled={!canSave || saving} hitSlop={8}>
          {saving ? <ActivityIndicator size="small" /> : <Text className={`text-[15px] font-medium ${canSave ? "text-brand" : "text-line"}`}>保存</Text>}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <View className="mx-5 mt-4 flex-row rounded-full bg-line p-1 dark:bg-slate-800">
          {(["expense", "income", "transfer"] as TxType[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setType(t)}
              className={`flex-1 rounded-full py-1.5 ${type === t ? "bg-white dark:bg-slate-600" : ""}`}
            >
              <Text className={`text-center text-sm ${type === t ? "font-medium text-ink dark:text-slate-100" : "text-muted"}`}>
                {t === "expense" ? "支出" : t === "income" ? "收入" : "转账"}
              </Text>
            </Pressable>
          ))}
        </View>

        <View className="mx-5 mt-6 flex-row items-baseline justify-center">
          <Text className="mr-1 text-2xl text-muted">¥</Text>
          <TextInput
            className="border-b border-line pb-1 text-4xl font-medium tabular-nums text-ink dark:border-slate-600 dark:text-slate-100"
            value={amountStr}
            onChangeText={setAmountStr}
            keyboardType="decimal-pad"
            autoFocus
          />
        </View>

        {type === "transfer" ? (
          <View className="mx-5 mt-6">
            <Text className="mb-2 text-xs text-muted">从</Text>
            <AccountChips accounts={accounts} selectedId={accountId} onSelect={setAccountId} />
            <Text className="mb-2 mt-4 text-xs text-muted">到</Text>
            <AccountChips accounts={accounts} selectedId={targetAccountId} onSelect={setTargetAccountId} />
          </View>
        ) : (
          <>
            <View className="mx-5 mt-6">
              <CategoryGrid categories={visibleCats} selectedId={categoryId} onSelect={(c) => setCategoryId(c.id)} />
            </View>
            <View className="mx-5 mt-6">
              <Text className="mb-2 text-xs text-muted">账户</Text>
              <AccountChips accounts={accounts} selectedId={accountId} onSelect={setAccountId} />
            </View>
          </>
        )}

        <View className="mx-5 mt-6">
          <Pressable onPress={() => setShowPicker((s) => !s)} className="self-start rounded-full bg-white px-4 py-2 dark:bg-slate-800">
            <Text className="text-xs text-ink-soft dark:text-slate-300">📅 {date}</Text>
          </Pressable>
          {showPicker && (
            <DateTimePicker
              value={fromDateStr(date)}
              mode="date"
              display="default"
              onChange={(_, d) => {
                setShowPicker(false);
                if (d) setDate(toDateStr(d));
              }}
            />
          )}

          <TextInput
            className="mt-3 rounded-2xl bg-white px-4 py-3 text-sm text-ink dark:bg-slate-800 dark:text-slate-100"
            placeholder="备注"
            placeholderTextColor="#94a3b8"
            value={note}
            onChangeText={setNote}
            maxLength={50}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function AccountChips({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: Account[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {accounts.map((a) => {
        const active = a.id === selectedId;
        return (
          <Pressable
            key={a.id}
            onPress={() => onSelect(a.id)}
            className={`flex-row items-center rounded-full px-3.5 py-2 ${active ? "bg-brand" : "bg-white dark:bg-slate-800"}`}
          >
            <Text className="mr-1.5 text-sm">{a.icon}</Text>
            <Text className={`text-xs ${active ? "font-medium text-white" : "text-ink-soft dark:text-slate-300"}`}>{a.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
