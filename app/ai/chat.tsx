import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DraftCard } from "@/components/DraftCard";
import { MarkdownLite } from "@/components/MarkdownLite";
import { VoiceInputButton } from "@/components/VoiceInputButton";
import { extractTransaction, type ExtractResult } from "@/ai/extract";
import { generateMonthlyInsight, getLatestInsight } from "@/ai/insights";
import { recognizeImage, isOcrAvailable } from "@/ai/ocr";
import { useAiStore } from "@/ai/useAiStore";
import { createTransaction } from "@/db/repo/transactions";
import { listCategories } from "@/db/repo/categories";
import { listAccounts } from "@/db/repo/accounts";
import { bumpDataVersion } from "@/lib/dataVersion";
import { thisMonth } from "@/lib/date";
import type { DraftTransaction } from "@/db/types";

interface ChatItem {
  id: string;
  kind: "user" | "draft" | "status";
  text?: string;
  draft?: ExtractResult;
  saved?: boolean;
}

export default function AiChatScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string; action?: string }>();
  const { kind, providerName, ocrReady, refresh } = useAiStore();
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [report, setReport] = useState<string | null>(null);
  const [reportBusy, setReportBusy] = useState(false);
  const [catMap, setCatMap] = useState<Map<number, string>>(new Map());
  const [regRunning, setRegRunning] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const didInit = useRef(false);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    listCategories().then((cats) => setCatMap(new Map(cats.map((c) => [c.id, c.name]))));
  }, []);

  useEffect(() => {
    getLatestInsight(thisMonth()).then((r) => r && setReport(r.contentMd));
  }, []);

  const pushItem = (item: ChatItem) => setItems((prev) => [...prev, item]);

  const handleSend = useCallback(async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    setInput("");
    pushItem({ id: `u${Date.now()}`, kind: "user", text });
    setBusy(true);
    try {
      const result = await extractTransaction(text);
      pushItem({ id: `d${Date.now()}`, kind: "draft", draft: result });
    } finally {
      setBusy(false);
    }
  }, [input, busy]);

  const handleOcr = useCallback(async () => {
    if (busy) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert("需要相册权限", "请在系统设置中允许访问相册");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (res.canceled || !res.assets[0]) return;
    const uri = res.assets[0].uri;
    setBusy(true);
    pushItem({ id: `u${Date.now()}`, kind: "user", text: "📷 识别一张票据…" });
    try {
      let ocrText = "";
      if (isOcrAvailable()) {
        const ocr = await recognizeImage(uri);
        ocrText = ocr.text;
      }
      if (!ocrText) {
        pushItem({ id: `s${Date.now()}`, kind: "status", text: "未能从图片中识别出文字" });
        return;
      }
      const result = await extractTransaction(ocrText, { isOcr: true });
      pushItem({ id: `d${Date.now()}`, kind: "draft", draft: result });
    } catch (e) {
      pushItem({ id: `s${Date.now()}`, kind: "status", text: `识别失败：${String(e)}` });
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const confirmDraft = useCallback(
    async (item: ChatItem) => {
      const d = item.draft!;
      if (d.amountCents == null) return;
      const cats = await listCategories();
      const accs = await listAccounts();
      if (accs.length === 0) {
        Alert.alert("无法入账", "请先在「我的 → 账户管理」创建一个账户");
        return;
      }
      const resolvedAccountId =
        d.accountId != null && accs.some((a) => a.id === d.accountId) ? d.accountId : accs[0].id;
      await createTransaction({
        type: d.type,
        amountCents: d.amountCents,
        accountId: resolvedAccountId,
        categoryId: d.categoryId,
        date: d.date ?? thisMonth() + "-01",
        datetime: d.datetime ?? undefined,
        note: d.note,
        source: d.source,
        aiRawInput: d.rawInput,
        aiConfidence: d.confidence,
      });
      setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, saved: true } : it)));
      bumpDataVersion();
      refresh();
    },
    [refresh],
  );

  const editDraft = useCallback((d: DraftTransaction) => {
    const p = new URLSearchParams({
      amount: d.amountCents != null ? (d.amountCents / 100).toString() : "",
      categoryId: String(d.categoryId ?? ""),
      accountId: String(d.accountId ?? ""),
      date: d.date ?? "",
      note: d.note ?? "",
      type: d.type,
    });
    router.push(`/add?${p.toString()}`);
  }, []);

  const runReport = useCallback(async () => {
    setReportBusy(true);
    try {
      const r = await generateMonthlyInsight(thisMonth());
      setReport(r.contentMd);
    } finally {
      setReportBusy(false);
    }
  }, []);

  // 从一级入口页带参数进来：q=直接发问，action=report/ocr 自动执行对应功能
  useEffect(() => {
    if (didInit.current) return;
    didInit.current = true;
    const q = typeof params.q === "string" ? params.q.trim() : "";
    const action = typeof params.action === "string" ? params.action : "";
    if (q) {
      void handleSend(q);
    } else if (action === "report") {
      void runReport();
    } else if (action === "ocr") {
      void handleOcr();
    }
  }, [params.q, params.action, handleSend, handleOcr, runReport]);

  const badgeColor = kind === "on-device" ? "bg-income" : kind === "lan" ? "bg-amber-400" : "bg-slate-400";

  return (
    <View className="flex-1 bg-canvas dark:bg-slate-900" style={{ paddingTop: insets.top + 8 }}>
      {/* 头部：返回 + 标题 + Provider 徽标 */}
      <View className="flex-row items-center gap-2 px-4 pb-3">
        <Pressable
          onPress={() => router.back()}
          className="h-9 w-9 items-center justify-center rounded-full bg-white active:opacity-70 dark:bg-slate-800"
          hitSlop={8}
        >
          <Ionicons name="chevron-back" size={20} color="#475569" />
        </Pressable>
        <Text className="flex-1 text-lg font-medium text-ink dark:text-slate-100">AI 助手</Text>
        <View className="flex-row items-center gap-1.5 rounded-full bg-white px-3 py-1.5 dark:bg-slate-800">
          <View className={`h-2 w-2 rounded-full ${badgeColor}`} />
          <Text className="text-xs text-muted dark:text-slate-300">{providerName}</Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        className="flex-1 px-5"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {/* 快捷入口 */}
        <View className="mb-4 flex-row gap-3">
          <Pressable onPress={runReport} className="flex-1 rounded-card bg-white p-4 active:opacity-70 dark:bg-slate-800" disabled={reportBusy}>
            {reportBusy ? <ActivityIndicator size="small" /> : <Text className="text-sm font-medium text-ink dark:text-slate-200">📈 生成本月消费报告</Text>}
          </Pressable>
          <Pressable onPress={handleOcr} className="flex-1 rounded-card bg-white p-4 active:opacity-70 dark:bg-slate-800">
            <Text className="text-sm font-medium text-ink dark:text-slate-200">📷 票据识别{ocrReady ? "" : "（未就绪）"}</Text>
          </Pressable>
        </View>

        {report && (
          <View className="mb-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <MarkdownLite content={report} />
          </View>
        )}

        {/* 对话流 */}
        {items.map((item) =>
          item.kind === "user" ? (
            <View key={item.id} className="mb-3 items-end">
              <View className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-2.5">
                <Text className="text-sm leading-5 text-white">{item.text}</Text>
              </View>
            </View>
          ) : item.kind === "status" ? (
            <Text key={item.id} className="mb-3 text-center text-xs text-muted">
              {item.text}
            </Text>
          ) : item.saved ? (
            <View key={item.id} className="mb-3 items-start">
              <View className="rounded-xl bg-income-soft px-3 py-2 dark:bg-slate-800">
                <Text className="text-sm text-income">✓ 已入账</Text>
              </View>
            </View>
          ) : (
            <View key={item.id} className="mb-2">
              <DraftCard
                draft={item.draft!}
                categoryName={item.draft!.categoryId != null ? (catMap.get(item.draft!.categoryId) ?? null) : null}
                accountName={null}
                onConfirm={() => confirmDraft(item).catch(() => Alert.alert("保存失败", "请重试"))}
                onCancel={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                onEdit={() => editDraft(item.draft!)}
              />
            </View>
          ),
        )}
        {busy && <ActivityIndicator className="mb-2" size="small" />}

        {/* dev 回归面板 */}
        {__DEV__ && (
          <View className="mb-4 rounded-card border border-dashed border-slate-300 p-3 dark:border-slate-600">
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-slate-400">[DEV] 记账解析回归（30 条口语用例）</Text>
              <Pressable
                onPress={async () => {
                  setRegRunning(true);
                  try {
                    const { runRegression } = await import("@/ai/regression");
                    const r = await runRegression();
                    const fails = r.results.filter((x) => !x.amountOk || !x.typeOk || !x.categoryOk);
                    Alert.alert(
                      "回归结果",
                      `金额命中 ${r.amountHit}/30 · 类型命中 ${r.typeHit}/30 · 分类命中 ${r.categoryHit}/30\n\n` +
                        fails
                          .slice(0, 8)
                          .map((f) => `「${f.input}」→ ¥${f.gotAmountCents ?? "?"} ${f.gotType ?? "?"}/${f.gotCategoryName ?? "?"}`)
                          .join("\n"),
                    );
                  } finally {
                    setRegRunning(false);
                  }
                }}
                disabled={regRunning}
              >
                {regRunning ? <ActivityIndicator size="small" /> : <Text className="text-xs text-brand">运行</Text>}
              </Pressable>
            </View>
          </View>
        )}
        <View className="h-2" />
      </ScrollView>

      {/* 输入区 */}
      <View
        className="flex-row items-center gap-2 border-t border-line bg-white px-4 py-2.5 dark:border-slate-700 dark:bg-slate-800"
        style={{ paddingBottom: Math.max(insets.bottom, 8) + 8 }}
      >
        <VoiceInputButton onText={setInput} size={36} disabled={busy} />
        <TextInput
          className="flex-1 rounded-full bg-canvas px-4 py-2.5 text-sm text-ink dark:bg-slate-700 dark:text-slate-100"
          placeholder="试试：今天午餐吃火锅花了 128"
          placeholderTextColor="#94a3b8"
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => void handleSend()}
          returnKeyType="send"
        />
        <Pressable onPress={() => void handleSend()} disabled={busy || !input.trim()} className="h-9 w-9 items-center justify-center rounded-full bg-brand disabled:bg-line">
          <Text className="text-white">↑</Text>
        </Pressable>
      </View>
    </View>
  );
}
