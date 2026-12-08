import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useNavigation } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ConfirmModal } from "@/components/ConfirmModal";
import * as DocumentPicker from "expo-document-picker";
import {
  MODEL_PRESETS,
  activateModel,
  cancelDownload,
  deleteModel,
  downloadModel,
  getMirrorBase,
  importGguf,
  listModels,
  setMirrorBase,
  type ModelInfo,
} from "@/ai/modelManager";
import { getOllamaBaseUrl } from "@/ai/providers/ollama";
import { useAiStore } from "@/ai/useAiStore";
import { setKV } from "@/db/repo/kv";
import { formatBytes, formatEta, formatSpeed } from "@/lib/format";

export default function ModelsScreen() {
  const refreshAi = useAiStore((s) => s.refresh);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [downloading, setDownloading] = useState<{
    filename: string;
    pct: number;
    bytesWritten: number;
    totalBytes: number;
    speedBps: number;
    etaSeconds: number;
  } | null>(null);
  const [mirror, setMirror] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("");
  const [saved, setSaved] = useState(false);

  const downloadingRef = useRef(downloading);
  downloadingRef.current = downloading;
  const navigation = useNavigation();
  const [backConfirm, setBackConfirm] = useState(false);
  const pendingBackAction = useRef<any>(null);

  // 下载中返回时弹自定义弹窗确认，避免误触中断；中断后再次下载可从断点续传
  useEffect(() => {
    const unsubscribe = navigation.addListener("beforeRemove", (e: any) => {
      const d = downloadingRef.current;
      if (!d || d.pct >= 100) return;
      e.preventDefault();
      pendingBackAction.current = e.data.action;
      setBackConfirm(true);
    });
    return unsubscribe;
  }, [navigation]);

  const confirmBack = useCallback(() => {
    setBackConfirm(false);
    cancelDownload();
    const action = pendingBackAction.current;
    pendingBackAction.current = null;
    if (action) navigation.dispatch(action);
  }, [navigation]);

  const load = useCallback(async () => {
    setModels(await listModels());
    setMirror(await getMirrorBase());
    setOllamaUrl(await getOllamaBaseUrl());
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const handleDownload = useCallback(
    async (preset: (typeof MODEL_PRESETS)[number]) => {
      setDownloading({ filename: preset.filename, pct: 0, bytesWritten: 0, totalBytes: 0, speedBps: 0, etaSeconds: -1 });
      try {
        await downloadModel(preset, ({ pct, bytesWritten, totalBytes, speedBps, etaSeconds }) =>
          setDownloading({
            filename: preset.filename,
            pct,
            bytesWritten: bytesWritten ?? 0,
            totalBytes: totalBytes ?? 0,
            speedBps: speedBps ?? 0,
            etaSeconds: etaSeconds ?? -1,
          }),
        );
        await load();
        await refreshAi();
        Alert.alert("下载完成", `${preset.label} 已激活`);
      } catch (e) {
        Alert.alert("下载失败", `${String(e)}\n\n可尝试在下方把下载源换成镜像（如 https://hf-mirror.com），或直接导入本地 gguf 文件。`);
      } finally {
        setDownloading(null);
      }
    },
    [load, refreshAi],
  );

  const handleImport = useCallback(async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    if (!asset.name.endsWith(".gguf")) {
      Alert.alert("格式不对", "请选择 .gguf 模型文件");
      return;
    }
    await importGguf(asset.uri, asset.name);
    await load();
    await refreshAi();
    Alert.alert("导入成功", `${asset.name} 已激活`);
  }, [load, refreshAi]);

  const handleActivate = useCallback(
    async (m: ModelInfo) => {
      await activateModel(m.id);
      await load();
      await refreshAi();
    },
    [load, refreshAi],
  );

  const handleDelete = useCallback(
    (m: ModelInfo) => {
      Alert.alert(`删除「${m.filename}」？`, "将同时删除本地模型文件", [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: async () => {
            await deleteModel(m.id);
            await load();
            await refreshAi();
          },
        },
      ]);
    },
    [load, refreshAi],
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-slate-900" edges={["top"]}>
      <Stack.Screen options={{ headerShown: true, title: "AI 模型管理", headerBackTitle: "返回" }} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 60 }}>
        {/* 已下载模型 */}
        {models.length > 0 && (
          <View className="mb-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <Text className="text-[15px] font-medium text-ink dark:text-slate-100">已下载的模型</Text>
            {models.map((m) => (
              <View key={m.id} className="mt-3 rounded-2xl bg-canvas p-4 dark:bg-slate-700/50">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1">
                    <Text className="text-[14px] font-medium text-ink dark:text-slate-100">{m.filename}</Text>
                    <Text className="mt-1 text-[11px] text-muted">
                      {m.fileExists ? formatBytes(m.sizeBytes) : "文件已丢失"} · {m.isActive ? "当前使用" : "未激活"}
                    </Text>
                  </View>
                  <View className="flex-row gap-2">
                    {!m.isActive && m.fileExists && (
                      <Pressable onPress={() => handleActivate(m)} className="rounded-full bg-brand px-3 py-1.5">
                        <Text className="text-xs text-white">启用</Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => handleDelete(m)} className="rounded-full bg-white px-3 py-1.5 dark:bg-slate-600">
                      <Text className="text-xs text-ink-soft dark:text-slate-300">删除</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* 下载进度 */}
        {downloading && (
          <View className="mb-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <View className="flex-row items-center justify-between">
              <Text className="flex-1 text-xs text-ink-soft dark:text-slate-300" numberOfLines={1}>
                正在下载 {downloading.filename}
              </Text>
              <Pressable
                onPress={() => {
                  cancelDownload();
                  setDownloading(null);
                }}
              >
                <Text className="text-xs text-expense">取消</Text>
              </Pressable>
            </View>
            <View className="mt-3 h-1.5 overflow-hidden rounded-full bg-line dark:bg-slate-700">
              <View className="h-full rounded-full bg-brand" style={{ width: `${Math.max(1, downloading.pct)}%` }} />
            </View>
            <View className="mt-1.5 flex-row justify-between">
              <Text className="text-[11px] text-muted">
                {downloading.pct}% · {formatBytes(downloading.bytesWritten)} / {formatBytes(downloading.totalBytes)}
              </Text>
              <Text className="text-[11px] text-muted" numberOfLines={1}>
                {formatSpeed(downloading.speedBps)} · 剩余 {formatEta(downloading.etaSeconds)}
              </Text>
            </View>
          </View>
        )}

        {/* 模型目录 */}
        <Text className="mb-3 mt-1 text-xs leading-5 text-muted">可下载模型（下载后自动激活，约 0.4~2GB，建议 Wi-Fi）</Text>
        {MODEL_PRESETS.map((p) => {
          const exists = models.some((m) => m.filename === p.filename && m.fileExists);
          return (
            <View key={p.filename} className="mb-2.5 rounded-card bg-white p-5 dark:bg-slate-800">
              <View className="flex-row items-center justify-between">
                <View className="flex-1">
                  <Text className="text-[15px] font-medium text-ink dark:text-slate-100">{p.label}</Text>
                  <Text className="mt-1 text-xs text-muted">{p.desc}</Text>
                </View>
                <Pressable
                  onPress={() => !exists && !downloading && handleDownload(p)}
                  disabled={exists || !!downloading}
                  className={`ml-2 rounded-full px-4 py-2 ${exists ? "bg-income-soft dark:bg-slate-700" : "bg-brand"}`}
                >
                  <Text className={`text-xs font-medium ${exists ? "text-income" : "text-white"}`}>{exists ? "已下载" : "下载"}</Text>
                </Pressable>
              </View>
            </View>
          );
        })}

        {/* 导入 */}
        <Pressable onPress={handleImport} className="mt-2 items-center rounded-card border border-dashed border-slate-300 py-4 dark:border-slate-600">
          <Text className="text-sm text-muted">📂 从文件导入 .gguf 模型</Text>
        </Pressable>

        {/* 下载源与 Ollama 配置 */}
        <View className="mt-5 rounded-card bg-white p-5 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">下载源</Text>
          <Text className="mt-1 text-[11px] leading-4 text-muted">国内网络可改为镜像 https://hf-mirror.com</Text>
          <View className="mt-3 flex-row items-center gap-2">
            <TextInput
              className="flex-1 rounded-xl bg-canvas px-4 py-2.5 text-xs text-ink dark:bg-slate-700 dark:text-slate-100"
              value={mirror}
              onChangeText={setMirror}
              autoCapitalize="none"
            />
            <Pressable
              onPress={async () => {
                await setMirrorBase(mirror);
                setSaved(true);
                setTimeout(() => setSaved(false), 1500);
              }}
              className="rounded-xl bg-brand px-4 py-2.5"
            >
              <Text className="text-xs text-white">{saved ? "已保存" : "保存"}</Text>
            </Pressable>
          </View>

          {__DEV__ && (
            <>
              <Text className="mt-5 text-[15px] font-medium text-ink dark:text-slate-100">Ollama 局域网 (仅开发模式)</Text>
              <Text className="mt-1 text-[11px] leading-4 text-muted">Mac 上运行 ollama serve 后填入其局域网地址</Text>
              <View className="mt-3 flex-row items-center gap-2">
                <TextInput
                  className="flex-1 rounded-xl bg-canvas px-4 py-2.5 text-xs text-ink dark:bg-slate-700 dark:text-slate-100"
                  value={ollamaUrl}
                  onChangeText={setOllamaUrl}
                  autoCapitalize="none"
                  placeholder="http://192.168.x.x:11434"
                  placeholderTextColor="#94a3b8"
                />
                <Pressable
                  onPress={async () => {
                    await setKV("ai.ollama_url", ollamaUrl.trim());
                    await refreshAi();
                    setSaved(true);
                    setTimeout(() => setSaved(false), 1500);
                  }}
                  className="rounded-xl bg-brand px-4 py-2.5"
                >
                  <Text className="text-xs text-white">{saved ? "已保存" : "保存"}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>

        <Text className="mt-5 px-1 text-[11px] leading-5 text-muted">
          模型仅在设备本地运行，推理过程不会联网。模型文件来自 Hugging Face 公开仓库。
        </Text>
      </ScrollView>
      <ConfirmModal
        visible={backConfirm}
        title="正在下载模型"
        message={`「${downloading?.filename ?? ""}」正在下载（${downloading?.pct ?? 0}%）。返回会中断本次下载，但已下载部分会保留，再次下载可从断点继续。要中断并返回吗？`}
        confirmText="中断并返回"
        cancelText="继续下载"
        destructive
        onConfirm={confirmBack}
        onCancel={() => setBackConfirm(false)}
      />
    </SafeAreaView>
  );
}
