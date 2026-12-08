import type { ChatMessage, GenerateOptions, GenerateResult, LlmProvider } from "../provider";
import { db, sqlite } from "@/db";
import { modelRegistry } from "@/db/schema";
import { eq } from "drizzle-orm";

// llama.rn 为原生模块，未安装/未链接时静默降级
// eslint-disable-next-line @typescript-eslint/no-var-requires
let Llama: any = null;
try {
  Llama = require("llama.rn");
} catch {
  Llama = null;
}

let ctx: any = null;
let loadedPath: string | null = null;

export async function getActiveModel(): Promise<{ id: number; filename: string; localPath: string } | null> {
  const rows = await db.select().from(modelRegistry).where(eq(modelRegistry.isActive, 1));
  const r = rows[0];
  if (!r) return null;
  return { id: r.id, filename: r.filename, localPath: r.localPath };
}

export const llamaRnProvider: LlmProvider = {
  id: "llama-rn",
  name: "端侧模型",
  kind: "on-device",

  async isAvailable() {
    if (!Llama) return false;
    try {
      const active = await getActiveModel();
      return !!active;
    } catch {
      return false;
    }
  },

  async init() {
    if (!Llama) throw new Error("llama.rn 未安装");
    const active = await getActiveModel();
    if (!active) throw new Error("没有已下载的模型");
    if (ctx && loadedPath === active.localPath) return; // 已加载
    await this.dispose();
    ctx = await Llama.initLlama({
      model: active.localPath,
      n_ctx: 2048, // 内存控制：小模型 + 短上下文
      n_batch: 256,
      n_threads: 0, // 0 = 自动
      use_mlock: false,
    });
    loadedPath = active.localPath;
  },

  async generate(messages: ChatMessage[], opts: GenerateOptions = {}): Promise<GenerateResult> {
    if (!ctx) await this.init();
    const started = Date.now();
    const completionParams: Record<string, unknown> = {
      messages,
      n_predict: opts.maxTokens ?? 256,
      temperature: opts.temperature ?? 0,
      top_p: 0.9,
      stop: ["</s>", "<|im_end|>"],
    };
    if (opts.jsonSchema) {
      completionParams.json_schema = JSON.stringify(opts.jsonSchema); // llama.cpp GBNF 约束解码
    }
    const result = await ctx.completion(completionParams);
    const text: string = result?.content ?? result?.text ?? "";
    return {
      text,
      tokens: result?.timings?.predicted_n ?? 0,
      elapsedMs: Date.now() - started,
    };
  },

  async dispose() {
    if (ctx) {
      try {
        await ctx.release();
      } catch {
        /* ignore */
      }
      ctx = null;
      loadedPath = null;
    }
  },
};

/** 内存告警时释放模型（App 级监听调用） */
export async function releaseModelOnMemoryWarning(): Promise<void> {
  if (loadedPath) await llamaRnProvider.dispose();
}
