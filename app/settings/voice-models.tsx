import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack, useNavigation } from "expo-router";
import { ConfirmModal } from "@/components/ConfirmModal";
import * as DocumentPicker from "expo-document-picker";
import {
  VOICE_MODEL_PRESETS,
  activateVoiceModel,
  cancelVoiceDownload,
  deleteVoiceModel,
  downloadVoiceModel,
  importVoiceModel,
  listVoiceModels,
  type VoiceDownloadProgress,
  type VoiceModelPreset,
  type VoiceModelRecord,
} from "@/ai/voiceModelManager";
import { formatBytes, formatEta, formatSpeed } from "@/lib/format";

type VoiceModelView = VoiceModelRecord & { fileExists: boolean; isActive: boolean };

export default function VoiceModelsScreen() {
  const [models, setModels] = useState<VoiceModelView[]>([]);
  const [downloading, setDownloading] = useState<{
    filename: string;
    pct: number;
    bytesWritten: number;
    totalBytes: number;
    speedBps: number;
    etaSeconds: number;
  } | null>(null);

  const downloadingRef = useRef(downloading);
  downloadingRef.current = downloading;
  const navigation = useNavigation();
  const [backConfirm, setBackConfirm] = useState(false);
  const pendingBackAction = useRef<any>(null);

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
    cancelVoiceDownload();
    const action = pendingBackAction.current;
    pendingBackAction.current = null;
    if (action) navigation.dispatch(action);
  }, [navigation]);

  const load = useCallback(async () => {
    setModels(await listVoiceModels());
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const active = models.find((m) => m.isActive && m.fileExists);

  const handleDownload = useCallback(
    async (preset: VoiceModelPreset) => {
      setDownloading({ filename: preset.filename, pct: 0, bytesWritten: 0, totalBytes: preset.sizeBytes, speedBps: 0, etaSeconds: -1 });
      try {
        await downloadVoiceModel(preset, (p: VoiceDownloadProgress) => {
          setDownloading({
            filename: preset.filename,
            pct: p.pct,
            bytesWritten: p.bytesWritten,
            totalBytes: p.totalBytes,
            speedBps: p.speedBps ?? 0,
            etaSeconds: p.etaSeconds ?? -1,
          });
        });
        await load();
        Alert.alert("下载完成", `${preset.label} 已激活，现在可在 AI 输入框用语音输入了。`);
      } catch (e) {
        Alert.alert(
          "下载失败",
          `${String(e)}\n\n可检查网络后重试；下载源与 AI 模型共用，可在「AI 模型管理」底部修改镜像。`,
        );
      } finally {
        setDownloading(null);
      }
    },
    [load],
  );

  const handleImport = useCallback(async () => {
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    if (!asset.name.toLowerCase().endsWith(".bin")) {
      Alert.alert("格式不对", "请选择 Whisper 的 .bin 模型文件（如 ggml-base.bin）");
      return;
    }
    try {
      await importVoiceModel(asset.uri, asset.name);
      await load();
      Alert.alert("导入成功", `${asset.name} 已激活`);
    } catch (e) {
      Alert.alert("导入失败", String(e));
    }
  }, [load]);

  const handleActivate = useCallback(
    async (m: VoiceModelView) => {
      await activateVoiceModel(m.id);
      await load();
    },
    [load],
  );

  const handleDelete = useCallback(
    (m: VoiceModelView) => {
      Alert.alert(`删除「${m.filename}」？`, "将同时删除本地模型文件", [
        { text: "取消", style: "cancel" },
        {
          text: "删除",
          style: "destructive",
          onPress: async () => {
            await deleteVoiceModel(m.id);
            await load();
          },
        },
      ]);
    },
    [load],
  );

  return (
    <SafeAreaView className="flex-1 bg-canvas dark:bg-slate-900" edges={["top"]}>
      <Stack.Screen options={{ headerShown: true, title: "语音模型管理", headerBackTitle: "返回" }} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 60 }}>
        {/* 当前状态 */}
        <View className="mb-4 rounded-card bg-brand-soft p-5 dark:bg-slate-800">
          <Text className="text-[15px] font-medium text-ink dark:text-slate-100">语音输入（本地 Whisper）</Text>
          <Text className="mt-2 text-xs leading-5 text-ink-soft dark:text-slate-400">
            {active
              ? `当前使用：${active.label || active.filename}`
              : "尚未下载语音模型。下载后，在 AI 输入框点麦克风即可离线识别中文。"}
          </Text>
          <Text className="mt-1 text-[11px] leading-4 text-muted">录音与识别全程在设备本地完成，不上传任何音频。</Text>
        </View>

        {/* 已下载模型 */}
        {models.length > 0 && (
          <View className="mb-4 rounded-card bg-white p-5 dark:bg-slate-800">
            <Text className="text-[15px] font-medium text-ink dark:text-slate-100">已下载的模型</Text>
            {models.map((m) => (
              <View key={m.id} className="mt-3 rounded-2xl bg-canvas p-4 dark:bg-slate-700/50">
                <View className="flex-row items-center justify-between">
                  <View className="flex-1">
                    <Text className="text-[14px] font-medium text-ink dark:text-slate-100" numberOfLines={1}>
                      {m.label || m.filename}
                    </Text>
                    <Text className="mt-1 text-[11px] text-muted">
                      {m.fileExists ? (m.sizeBytes > 0 ? formatBytes(m.sizeBytes) : "本地文件") : "文件已丢失"}
                      {" · "}
                      {m.isActive ? "当前使用" : "未激活"}
                    </Text>
                  </View>
                  <View className="flex-row gap-2">
                    {!m.isActive && m.fileExists && (
                      <Pressable onPress={() => void handleActivate(m)} className="rounded-full bg-brand px-3 py-1.5">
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
                  cancelVoiceDownload();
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

        {/* 可下载预设 */}
        <Text className="mb-3 mt-1 text-xs leading-5 text-muted">可下载模型（下载后自动激活，建议 Wi-Fi）</Text>
        {VOICE_MODEL_PRESETS.map((p) => {
          const exists = models.some((m) => m.filename === p.filename && m.fileExists);
          return (
            <View key={p.filename} className="mb-2.5 rounded-card bg-white p-5 dark:bg-slate-800">
              <View className="flex-row items-center justify-between">
                <View className="flex-1">
                  <Text className="text-[15px] font-medium text-ink dark:text-slate-100">{p.label}</Text>
                  <Text className="mt-1 text-xs text-muted">{p.desc}</Text>
                </View>
                <Pressable
                  onPress={() => !exists && !downloading && void handleDownload(p)}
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
        <Pressable
          onPress={() => void handleImport()}
          className="mt-2 items-center rounded-card border border-dashed border-slate-300 py-4 dark:border-slate-600"
        >
          <Text className="text-sm text-muted">📂 从文件导入 .bin 语音模型</Text>
        </Pressable>

        <Text className="mt-5 px-1 text-[11px] leading-5 text-muted">
          模型文件为 Whisper GGML 格式（.bin），来自 Hugging Face 公开仓库 ggerganov/whisper.cpp。切换模型后立即生效，识别在设备本地完成。
        </Text>
      </ScrollView>
      <ConfirmModal
        visible={backConfirm}
        title="正在下载语音模型"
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
