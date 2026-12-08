import type { ChatMessage, GenerateOptions, GenerateResult, LlmProvider } from "../provider";
import { getKV } from "@/db/repo/kv";

/** Ollama 局域网地址，设置页可改；仅 __DEV__ 生效 */
export async function getOllamaBaseUrl(): Promise<string> {
  return (await getKV("ai.ollama_url")) ?? "http://localhost:11434";
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 2000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const ollamaProvider: LlmProvider = {
  id: "ollama",
  name: "Ollama (局域网)",
  kind: "lan",

  async isAvailable() {
    try {
      const base = await getOllamaBaseUrl();
      const res = await fetchWithTimeout(`${base}/api/tags`);
      return res.ok;
    } catch {
      return false;
    }
  },

  async init() {
    /* 探活即用 */
  },

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<GenerateResult> {
    const base = await getOllamaBaseUrl();
    const started = Date.now();
    const body: Record<string, unknown> = {
      model: (await getKV("ai.ollama_model")) ?? "qwen2.5:3b",
      messages,
      stream: false,
      format: opts.jsonSchema ? "json" : undefined,
      options: {
        temperature: opts.temperature ?? 0,
        num_predict: opts.maxTokens ?? 256,
      },
    };
    const res = await fetchWithTimeout(
      `${base}/api/chat`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
      120_000,
    );
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = (await res.json()) as { message?: { content?: string }; eval_count?: number };
    return {
      text: data.message?.content ?? "",
      tokens: data.eval_count ?? 0,
      elapsedMs: Date.now() - started,
    };
  },

  async dispose() {
    /* 无状态 */
  },
};
