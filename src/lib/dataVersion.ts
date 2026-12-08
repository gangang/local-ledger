// 数据变更通知：SQLite 是唯一事实源，写操作后 bump，页面据此重查
import { create } from "zustand";

interface DataVersionState {
  version: number;
  bump: () => void;
}

export const useDataVersion = create<DataVersionState>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));

export function bumpDataVersion(): void {
  useDataVersion.getState().bump();
}
