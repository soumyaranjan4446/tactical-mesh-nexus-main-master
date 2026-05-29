import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface LogLine {
  id: number;
  ts: number;
  dir: "rx" | "tx" | "sys";
  text: string;
}

interface AppState {
  connected: boolean;
  myNodeId: string | null;
  myMac: string | null;
  activeThread: string | null;
  selectedNode: string | null;
  wifiActive: boolean;
  log: LogLine[];
  incomingImages: Record<string, { chunks: string[]; received: number; total?: number; from: string }>;
  incomingVideo: Record<string, string>; // threadId -> base64
  setConnected: (v: boolean) => void;
  setIdentity: (id: string, mac: string) => void;
  setActiveThread: (id: string | null) => void;
  setSelectedNode: (id: string | null) => void;
  setWifiActive: (v: boolean) => void;
  pushLog: (dir: LogLine["dir"], text: string) => void;
  upsertIncomingImage: (id: string, from: string, index: number, data: string, total?: number) => void;
  clearIncomingImage: (id: string) => void;
  setIncomingVideo: (threadId: string, b64: string) => void;
}

let logCounter = 0;

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      connected: false,
  myNodeId: null,
  myMac: null,
  activeThread: null,
  selectedNode: null,
  wifiActive: false,
  log: [],
  incomingImages: {},
  incomingVideo: {},
  setConnected: (v) => set({ connected: v }),
  setIdentity: (id, mac) => set({ myNodeId: id, myMac: mac }),
  setActiveThread: (id) => set({ activeThread: id, selectedNode: id }),
  setSelectedNode: (id) => set({ selectedNode: id }),
  setWifiActive: (v) => set({ wifiActive: v }),
  pushLog: (dir, text) =>
    set((s) => ({
      log: [...s.log.slice(-400), { id: ++logCounter, ts: Date.now(), dir, text }],
    })),
  upsertIncomingImage: (id, from, index, data, total) =>
    set((s) => {
      const cur = s.incomingImages[id] ?? { chunks: [], received: 0, from, total };
      const chunks = [...cur.chunks];
      chunks[index] = data;
      const received = chunks.filter(Boolean).length;
      return {
        incomingImages: {
          ...s.incomingImages,
          [id]: { chunks, received, total: total ?? cur.total, from },
        },
      };
    }),
  clearIncomingImage: (id) =>
    set((s) => {
      const { [id]: _, ...rest } = s.incomingImages;
      return { incomingImages: rest };
    }),
  setIncomingVideo: (threadId, b64) =>
    set((s) => ({ incomingVideo: { ...s.incomingVideo, [threadId]: b64 } })),
    }),
    {
      name: `tactical_c2_store_${typeof window !== "undefined" ? window.location.port : "default"}`,
      partialize: (state) => ({ myNodeId: state.myNodeId, myMac: state.myMac }),
    }
  )
);
