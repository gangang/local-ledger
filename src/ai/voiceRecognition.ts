// 本地语音识别：PCM 录音（16kHz/mono/16bit）→ Whisper GGUF 本地转写，全程离线
// 录音用 @fugood/react-native-audio-pcm-stream，转写用 whisper.rn
import { PermissionsAndroid, Platform } from "react-native";
import { Buffer } from "buffer";
import { initWhisper, type WhisperContext } from "whisper.rn";
import { getActiveVoiceModel } from "./voiceModelManager";

// PCM 库的类型声明在 index.d.ts 里用的是旧模块名，这里用 require 避免类型冲突
// eslint-disable-next-line @typescript-eslint/no-var-requires
const LiveAudioStream = require("@fugood/react-native-audio-pcm-stream").default;

const SAMPLE_RATE = 16000;

let whisperCtx: WhisperContext | null = null;
let whisperPath: string | null = null;

/** 加载/复用 Whisper 上下文（同一模型路径复用，避免重复加载大模型） */
async function ensureWhisper(modelPath: string): Promise<WhisperContext> {
  if (whisperCtx && whisperPath === modelPath) return whisperCtx;
  if (whisperCtx) {
    try { await whisperCtx.release(); } catch { /* ignore */ }
    whisperCtx = null;
  }
  whisperCtx = await initWhisper({ filePath: modelPath });
  whisperPath = modelPath;
  return whisperCtx;
}

export async function releaseWhisper(): Promise<void> {
  if (whisperCtx) {
    try { await whisperCtx.release(); } catch { /* ignore */ }
    whisperCtx = null;
    whisperPath = null;
  }
}

/** 申请麦克风权限 */
export async function requestMicPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return true;
  const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, {
    title: "麦克风权限",
    message: "语音输入需要使用麦克风，录音只在本地处理，不会上传。",
    buttonNeutral: "稍后再说",
    buttonNegative: "拒绝",
    buttonPositive: "允许",
  });
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

export interface VoiceSession {
  stop: () => Promise<string>; // 停止录音并转写，返回识别文字
}

/** 开始一次语音输入：启动 PCM 录音，返回 session；调用 stop() 结束并转写 */
export async function startVoiceInput(): Promise<VoiceSession> {
  const ok = await requestMicPermission();
  if (!ok) throw new Error("MIC_PERMISSION_DENIED");

  const model = await getActiveVoiceModel();
  if (!model) throw new Error("NO_VOICE_MODEL");

  // 提前加载模型（录音期间并行加载）
  const modelLoad = ensureWhisper(model.localPath);

  const chunks: Buffer[] = [];
  const dataSub = LiveAudioStream.on("data", (data: string) => {
    try { chunks.push(Buffer.from(data, "base64")); } catch { /* ignore bad chunk */ }
  });

  LiveAudioStream.init({
    sampleRate: SAMPLE_RATE,
    channels: 1,
    bitsPerSample: 16,
    audioSource: 6, // VOICE_RECOGNITION
    bufferSize: 4096,
  });
  LiveAudioStream.start();

  let stopped = false;
  return {
    stop: async () => {
      if (stopped) return "";
      stopped = true;
      try { dataSub.remove(); } catch { /* ignore */ }
      try { await LiveAudioStream.stop(); } catch { /* ignore */ }

      const totalBytes = chunks.reduce((s, c) => s + c.length, 0);
      if (totalBytes < SAMPLE_RATE) throw new Error("NO_AUDIO"); // 少于约 0.5s

      // 合并 16-bit PCM chunks。
      // 注意：whisper.rn@0.7.4 的 transcribeData 期望【原始 16-bit PCM】，
      // 它内部 decodePcm16 会自行做 int16→float32 归一化；不要预先转 float32，
      // 否则 float 字节被按 int16 解读成噪声（表现为时长翻倍 + 完全乱码）。
      const pcm = Buffer.alloc(totalBytes);
      let offset = 0;
      for (const c of chunks) { c.copy(pcm, offset); offset += c.length; }

      const ctx = await modelLoad;
      // 传入精确大小的 16-bit PCM ArrayBuffer（排除 Buffer 共享池的额外空间）
      const pcmBuffer = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length);
      const { promise } = ctx.transcribeData(pcmBuffer, {
        language: "zh",
        maxThreads: 4,
      });
      const result = await promise;
      return (result.result ?? "").trim();
    },
  };
}
