import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { NumPad, applyNumKey } from "@/components/NumPad";
import { CategoryGrid } from "@/components/CategoryGrid";
import { extractTransaction } from "@/ai/extract";
import { createTransaction } from "@/db/repo/transactions";
import { listCategories } from "@/db/repo/categories";
import { listAccounts } from "@/db/repo/accounts";
import { bumpDataVersion } from "@/lib/dataVersion";
import { toCents, formatCents } from "@/lib/money";
import { addDays, fromDateStr, toDateStr, today } from "@/lib/date";
import type { Account, Category, TxType } from "@/db/types";

const TYPES: Array<{ key: TxType; label: string }> = [
  { key: "expense", label: "支出" },
  { key: "income", label: "收入" },
  { key: "transfer", label: "转账" },
];

export default function AddScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();

  const [type, setType] = useState<TxType>("expense");
  const [amountStr, setAmountStr] = useState("");
  const [cats, setCats] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [targetAccountId, setTargetAccountId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today());
  const [showPicker, setShowPicker] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([listCategories(), listAccounts()]).then(([c, a]) => {
      setCats(c);
      setAccounts(a);
      setAccountId((prev) => prev ?? a[0]?.id ?? null);
    });
  }, []);

  // 从 AI 助手「去修改」跳转过来的预填
  useEffect(() => {
    if (params?.amount) setAmountStr(String(params.amount));
    const t = String(params?.type ?? "");
    if (t === "expense" || t === "income" || t === "transfer") setType(t);
    if (params?.categoryId) setCategoryId(Number(params.categoryId));
    if (params?.accountId) setAccountId(Number(params.accountId));
    const d = String(params?.date ?? "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) setDate(d);
    if (params?.note) setNote(String(params.note));
  }, [params]);

  const visibleCats = useMemo(() => cats.filter((c) => c.type === type), [cats, type]);

  const amountCents = toCents(amountStr);
  const canSave = amountCents != null && amountCents > 0 && accountId != null && (type !== "transfer" || (targetAccountId != null && targetAccountId !== accountId));

  const handleAiParse = useCallback(async () => {
    const text = aiInput.trim();
    if (!text || aiBusy) return;
    setAiBusy(true);
    setAiMsg(null);
    try {
      const d = await extractTransaction(text);
      if (d.amountCents != null) {
        setAmountStr((d.amountCents / 100).toString());
        setType(d.type === "income" ? "income" : "expense");
        if (d.categoryId) setCategoryId(d.categoryId);
        if (d.accountId) setAccountId(d.accountId);
        if (d.date) setDate(d.date);
        if (d.note) setNote(d.note);
        setAiMsg(`已填入（置信度 ${d.confidence}%，${d.providerName}）`);
      } else {
        setAiMsg("未能解析出金额，请手动输入");
      }
      setAiInput("");
    } finally {
      setAiBusy(false);
    }
  }, [aiInput, aiBusy]);

  const handleSave = useCallback(async () => {
    if (!canSave || amountCents == null || accountId == null || saving) return;
    setSaving(true);
    try {
      await createTransaction({
        type,
        amountCents,
        accountId,
        targetAccountId: type === "transfer" ? targetAccountId : null,
        categoryId: type === "transfer" ? null : categoryId,
        date,
        datetime: `${date}T${new Date().toTimeString().slice(0, 8)}`,
        note,
        source: "manual",
      });
      bumpDataVersion();
      router.back();
    } finally {
      setSaving(false);
    }
  }, [canSave, amountCents, accountId, targetAccountId, categoryId, date, note, type, saving]);

  const dateChips: Array<{ label: string; value: string }> = [
    { label: "今天", value: today() },
    { label: "昨天", value: addDays(today(), -1) },
    { label: "前天", value: addDays(today(), -2) },
  ];

  return (
    <KeyboardAvoidingView className="flex-1 bg-canvas dark:bg-slate-900" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      {/* 顶部栏 */}
      <View className="flex-row items-center justify-between px-5 pt-3" style={{ marginTop: insets.top }}>
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Text className="text-[15px] text-muted">取消</Text>
        </Pressable>
        <View className="flex-row rounded-full bg-line p-1 dark:bg-slate-800">
          {TYPES.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => {
                setType(t.key);
                setCategoryId(null);
              }}
              className={`rounded-full px-4 py-1.5 ${type === t.key ? "bg-white dark:bg-slate-600" : ""}`}
            >
              <Text className={`text-sm ${type === t.key ? (t.key === "income" ? "font-medium text-income" : t.key === "expense" ? "font-medium text-expense" : "font-medium text-ink") : "text-muted"}`}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={handleSave} disabled={!canSave || saving} hitSlop={8}>
          {saving ? (
            <ActivityIndicator size="small" />
          ) : (
            <Text className={`text-[15px] font-medium ${canSave ? "text-brand" : "text-line"}`}>保存</Text>
          )}
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {/* AI 一句话输入 */}
        <View className="mx-5 mt-4 rounded-card bg-brand-soft px-4 py-3 dark:bg-slate-800">
          <View className="flex-row items-center gap-2">
            <Text className="text-lg">✨</Text>
            <TextInput
              className="flex-1 text-sm text-ink dark:text-slate-100"
              placeholder="AI 记账：今天午餐和朋友吃火锅花了 128"
              placeholderTextColor="#94a3b8"
              value={aiInput}
              onChangeText={setAiInput}
              onSubmitEditing={handleAiParse}
              returnKeyType="done"
            />
            <Pressable onPress={handleAiParse} disabled={aiBusy || !aiInput.trim()} className="rounded-full bg-brand px-3 py-1.5 disabled:bg-slate-300">
              {aiBusy ? <ActivityIndicator size="small" color="#fff" /> : <Text className="text-xs font-medium text-white">解析</Text>}
            </Pressable>
          </View>
          {aiMsg && <Text className="mt-2 text-xs text-ink-soft dark:text-slate-400">{aiMsg}</Text>}
        </View>

        {/* 金额显示 */}
        <View className="mx-5 mt-6 flex-row items-baseline justify-center py-2">
          <Text className="mr-1 text-2xl text-muted">¥</Text>
          <Text className="text-[44px] font-medium tracking-tight text-ink tabular-nums dark:text-slate-100">
            {amountStr === "" ? "0" : amountStr}
          </Text>
        </View>

        {/* 分类宫格 / 转账账户 */}
        {type !== "transfer" ? (
          <View className="mx-5 mt-6">
            <CategoryGrid
              categories={visibleCats}
              selectedId={categoryId}
              onSelect={(c) => setCategoryId(c.id)}
            />
          </View>
        ) : (
          <View className="mx-5 mt-6">
            <Text className="mb-2 text-xs text-muted">从</Text>
            <AccountChips accounts={accounts} selectedId={accountId} onSelect={setAccountId} />
            <Text className="mb-2 mt-4 text-xs text-muted">到</Text>
            <AccountChips accounts={accounts} selectedId={targetAccountId} onSelect={setTargetAccountId} />
          </View>
        )}

        {/* 账户（支出/收入） */}
        {type !== "transfer" && (
          <View className="mx-5 mt-6">
            <Text className="mb-2 text-xs text-muted">账户</Text>
            <AccountChips accounts={accounts} selectedId={accountId} onSelect={setAccountId} />
          </View>
        )}

        {/* 日期 + 备注 */}
        <View className="mx-5 mt-6">
          <View className="flex-row items-center gap-2">
            {dateChips.map((c) => (
              <Pressable
                key={c.value}
                onPress={() => {
                  setDate(c.value);
                  setShowPicker(false);
                }}
                className={`rounded-full px-3.5 py-1.5 ${date === c.value && !showPicker ? "bg-brand" : "bg-line dark:bg-slate-800"}`}
              >
                <Text className={`text-xs ${date === c.value && !showPicker ? "text-white" : "text-muted"}`}>{c.label}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setShowPicker((s) => !s)}
              className={`rounded-full px-3.5 py-1.5 ${showPicker || !dateChips.some((c) => c.value === date) ? "bg-brand" : "bg-line dark:bg-slate-800"}`}
            >
              <Text className={`text-xs ${showPicker || !dateChips.some((c) => c.value === date) ? "text-white" : "text-muted"}`}>
                选日期 ▾
              </Text>
            </Pressable>
          </View>
          {showPicker && (
            <DateTimePicker
              value={fromDateStr(date)}
              mode="date"
              display="default"
              maximumDate={new Date()}
              onChange={(_, d) => {
                setShowPicker(false);
                if (d) setDate(toDateStr(d));
              }}
            />
          )}
          <TextInput
            className="mt-3 rounded-2xl bg-white px-4 py-3 text-sm text-ink dark:bg-slate-800 dark:text-slate-100"
            placeholder="备注（可选）"
            placeholderTextColor="#94a3b8"
            value={note}
            onChangeText={setNote}
            maxLength={50}
          />
        </View>

        {/* 数字键盘 */}
        <View className="mx-5 mt-6">
          <NumPad onKey={(k) => setAmountStr((s) => applyNumKey(s, k))} />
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
