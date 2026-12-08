export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface GenerateOptions {
  temperature?: number;
  maxTokens?: number;
  /** JSON Schema，端侧走约束解码；Ollama 走 format:json */
  jsonSchema?: object;
  onToken?: (token: string) => void;
  signal?: AbortSignal;
}

export interface GenerateResult {
  text: string;
  tokens: number;
  elapsedMs: number;
}

export interface LlmProvider {
  id: string;
  name: string;
  kind: "on-device" | "lan";
  /** 是否可用（端侧=有已下载的模型且能加载；lan=探活成功） */
  isAvailable(): Promise<boolean>;
  /** 加载模型 / 建立连接，可重复调用 */
  init(): Promise<void>;
  generate(messages: ChatMessage[], opts?: GenerateOptions): Promise<GenerateResult>;
  dispose(): Promise<void>;
}

/** Provider 选择链：端侧 → (dev) 局域网 Ollama → null（上层走规则兜底） */
export async function selectProvider(): Promise<LlmProvider | null> {
  const { llamaRnProvider } = await import("./providers/llama-rn");
  if (await llamaRnProvider.isAvailable()) return llamaRnProvider;
  if (__DEV__) {
    const { ollamaProvider } = await import("./providers/ollama");
    if (await ollamaProvider.isAvailable()) return ollamaProvider;
  }
  return null;
}
