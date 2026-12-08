import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { getActiveVoiceModel } from "@/ai/voiceModelManager";
import { startVoiceInput, type VoiceSession } from "@/ai/voiceRecognition";

/**
 * 语音输入按钮（本地 Whisper）：点按开始录音、再点按停止并本地转写。
 * 全程离线，不上传音频。识别结果回填输入框，用户确认后再发送。
 * 未下载语音模型时，引导前往模型管理页下载。
 */
export function VoiceInputButton({
  onText,
  size = 36,
  disabled = false,
}: {
  /** 收到识别文字，外部直接 setInput 即可 */
  onText: (text: string) => void;
  size?: number;
  disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const sessionRef = useRef<VoiceSession | null>(null);

  const toggle = useCallback(async () => {
    if (disabled || state === "transcribing") return;

    if (state === "recording") {
      // 停止录音 → 转写
      const session = sessionRef.current;
      sessionRef.current = null;
      setState("transcribing");
      try {
        const text = await session?.stop();
        if (text) onText(text);
        else Alert.alert("未识别到内容", "没听清或录音太短，请重试");
      } catch (e) {
        const code = e instanceof Error ? e.message : String(e);
        if (code === "NO_VOICE_MODEL") {
          Alert.alert("需要先下载语音模型", "首次使用语音输入需要下载 Whisper 本地模型（离线识别用）。", [
            { text: "取消" },
            { text: "去下载", onPress: () => router.push("/settings/voice-models") },
          ]);
        } else if (code === "MIC_PERMISSION_DENIED") {
          Alert.alert("需要麦克风权限", "请在系统设置 → 应用管理 → 本地记账 → 权限中允许「麦克风」。");
        } else if (code === "NO_AUDIO") {
          Alert.alert("录音太短", "请按住说完整的一句话再停止");
        } else {
          Alert.alert("识别失败", "本地识别出现问题，请重试");
        }
      } finally {
        setState("idle");
      }
      return;
    }

    // 开始录音
    try {
      const model = await getActiveVoiceModel();
      if (!model) {
        Alert.alert("需要先下载语音模型", "首次使用语音输入需要下载 Whisper 本地模型（离线识别用）。", [
          { text: "取消" },
          { text: "去下载", onPress: () => router.push("/settings/voice-models") },
        ]);
        return;
      }
      const session = await startVoiceInput();
      sessionRef.current = session;
      setState("recording");
    } catch (e) {
      const code = e instanceof Error ? e.message : String(e);
      if (code === "MIC_PERMISSION_DENIED") {
        Alert.alert("需要麦克风权限", "请允许使用麦克风，否则无法进行语音输入。");
      } else {
        Alert.alert("启动失败", "无法启动录音，请稍后重试");
      }
    }
  }, [state, disabled, onText]);

  const recording = state === "recording";
  const busy = state === "transcribing";

  return (
    <Pressable
      onPress={() => void toggle()}
      disabled={disabled || busy}
      className="items-center justify-center rounded-full"
      style={{
        width: size,
        height: size,
        backgroundColor: recording ? "#fee2e2" : busy ? "#eef2ff" : "#eef2ff",
        opacity: disabled ? 0.5 : 1,
      }}
      hitSlop={6}
      accessibilityLabel={recording ? "停止录音" : busy ? "识别中" : "开始语音输入"}
    >
      {busy ? (
        <ActivityIndicator size="small" color="#4f7cff" />
      ) : (
        <Ionicons
          name={recording ? "stop-circle" : "mic"}
          size={size * 0.55}
          color={recording ? "#e11d48" : "#4f7cff"}
        />
      )}
    </Pressable>
  );
}
