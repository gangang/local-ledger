// OCR：ML Kit 文本识别（双端 on-device），预留 OcrProvider 接口
import { cleanOcrText } from "./extract";

export interface OcrResult {
  text: string;
  blocks: string[];
}

// 原生模块可能未链接，静默降级
let MlKit: any = null;
try {
  MlKit = require("@react-native-ml-kit/text-recognition");
} catch {
  MlKit = null;
}

export function isOcrAvailable(): boolean {
  return !!MlKit;
}

/** 对本地图片 uri 做 on-device 文本识别 */
export async function recognizeImage(imageUri: string): Promise<OcrResult> {
  if (!MlKit) throw new Error("OCR 组件不可用（原生模块未链接）");
  // 库同时兼容 default 导出与命名导出
  const TextRecognition = MlKit.default ?? MlKit;
  const result = await TextRecognition.recognize(imageUri);
  const blocks: string[] =
    result?.blocks?.map((b: { text: string }) => b.text).filter(Boolean) ?? [];
  const text = result?.text ?? blocks.join("\n");
  return { text: cleanOcrText(text), blocks };
}

/** 从 OCR 文本中提取金额候选（识别页展示用，最终仍走抽取管线确认） */
export function amountCandidatesCents(text: string): number[] {
  const candidates = new Set<number>();
  // 金额常见写法：¥128.00 / 128.50元 / 合计：23 / 实付 45.6
  const re = /(?:¥|￥|实付|合计|总计|应付|金额)[:：]?\s*(\d+(?:\.\d{1,2})?)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = Math.round(parseFloat(m[1]) * 100);
    if (v > 0) candidates.add(v);
  }
  return [...candidates].sort((a, b) => b - a);
}
