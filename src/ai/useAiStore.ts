// AI 状态 store：当前 Provider、模型状态，供页面显示徽标
import { create } from "zustand";
import { selectProvider } from "./provider";
import { getActiveModel } from "./providers/llama-rn";
import { isOcrAvailable } from "./ocr";

export type AiKind = "none" | "on-device" | "lan";

interface AiState {
  kind: AiKind;
  providerName: string;
  modelName: string | null;
  checking: boolean;
  ocrReady: boolean;
  refresh: () => Promise<void>;
}

export const useAiStore = create<AiState>((set) => ({
  kind: "none",
  providerName: "规则解析",
  modelName: null,
  checking: false,
  ocrReady: false,
  refresh: async () => {
    set({ checking: true });
    try {
      const provider = await selectProvider();
      if (provider) {
        const model = provider.kind === "on-device" ? await getActiveModel() : null;
        set({
          kind: provider.kind,
          providerName: model ? model.filename.replace(/\.gguf$/i, "") : provider.name,
          modelName: model?.filename ?? null,
        });
      } else {
        set({ kind: "none", providerName: "规则解析", modelName: null });
      }
      set({ ocrReady: isOcrAvailable() });
    } finally {
      set({ checking: false });
    }
  },
}));
