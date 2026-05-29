import { create } from "zustand";
import { db } from "@/lib/db";
import { serial } from "@/lib/serial";
import { useAppStore } from "./useAppStore";
import { toast } from "sonner";

interface OutgoingTransfer {
  msgId: string;
  from: string;
  to: string;
  chunks: string[];
  currentIndex: number;
  type: "image" | "video";
}

interface IncomingTransfer {
  from: string;
  chunks: string[];
  total: number;
  received: number;
  type: "image" | "video";
}

interface TransmissionState {
  outgoingQueue: OutgoingTransfer[];
  isTransmitting: boolean;
  incomingTransfers: Record<string, IncomingTransfer>;
  
  enqueueTransmission: (msgId: string, to: string, chunks: string[], type?: "image" | "video") => void;
  advanceOutgoingQueue: () => Promise<void>;
  handleTxSuccess: () => Promise<void>;
  handleTxError: (err: string) => Promise<void>;
  handleIncomingChunk: (msgId: string, from: string, index: number, total: number, data: string, targetThread: string, type?: "image" | "video") => Promise<void>;
}

export const useTransmissionStore = create<TransmissionState>((set, get) => ({
  outgoingQueue: [],
  isTransmitting: false,
  incomingTransfers: {},

  enqueueTransmission: async (msgId, to, chunks, type = "image") => {
    const from = useAppStore.getState().myNodeId || "UNKNOWN";
    set((state) => ({
      outgoingQueue: [...state.outgoingQueue, { msgId, from, to, chunks, currentIndex: 0, type }],
    }));
    await get().advanceOutgoingQueue();
  },

  advanceOutgoingQueue: async () => {
    const state = get();
    if (state.isTransmitting || state.outgoingQueue.length === 0) return;
    
    set({ isTransmitting: true });
    const currentTx = state.outgoingQueue[0];
    
    if (currentTx.currentIndex >= currentTx.chunks.length) {
      // Finished
      set((s) => ({
        outgoingQueue: s.outgoingQueue.slice(1),
        isTransmitting: false,
      }));
      await db.messages.update(currentTx.msgId, { status: "delivered", progress: 1 });
      await get().advanceOutgoingQueue();
      return;
    }
    
    // Send next chunk
    const chunkData = currentTx.chunks[currentTx.currentIndex];
    let payload = "";
    if (currentTx.type === "video") {
      // VID_FILE|FROM|TO|MSG_ID|INDEX|TOTAL_CHUNKS|<CHARS> (Index is 1-based)
      payload = `VID_FILE|${currentTx.from}|${currentTx.to}|${currentTx.msgId}|${currentTx.currentIndex + 1}|${currentTx.chunks.length}|${chunkData}`;
    } else {
      // IMG|FROM|TO|MSG_ID|INDEX|TOTAL_CHUNKS|<CHARS> (Index is 1-based)
      payload = `IMG|${currentTx.from}|${currentTx.to}|${currentTx.msgId}|${currentTx.currentIndex + 1}|${currentTx.chunks.length}|${chunkData}`;
    }
    
    // Update DB progress
    const progress = currentTx.currentIndex / currentTx.chunks.length;
    await db.messages.update(currentTx.msgId, { progress });
    
    // Write to serial
    await serial.write({ action: "transmit", payload });
  },

  handleTxSuccess: async () => {
    const state = get();
    if (!state.isTransmitting || state.outgoingQueue.length === 0) return;
    
    set((s) => {
      const q = [...s.outgoingQueue];
      q[0] = { ...q[0], currentIndex: q[0].currentIndex + 1 };
      return { outgoingQueue: q, isTransmitting: false };
    });
    
    // Minimized delay for high-speed Wi-Fi / ESP-NOW UART processing
    await new Promise((r) => setTimeout(r, 10));
    
    // Immediately process next in queue (which might be next chunk)
    await get().advanceOutgoingQueue();
  },

  handleTxError: async (err: string) => {
    const state = get();
    if (!state.isTransmitting || state.outgoingQueue.length === 0) return;
    
    toast.error(`Hardware Error: ${err}. Retrying chunk...`);
    set({ isTransmitting: false });
    
    // Backoff before retry
    await new Promise((r) => setTimeout(r, 500));
    await get().advanceOutgoingQueue();
  },

  handleIncomingChunk: async (msgId, from, index, total, data, targetThread, type = "image") => {
    // index is 1-based
    set((state) => {
      const current = state.incomingTransfers[msgId] ?? { from: targetThread, chunks: [], total, received: 0, type };
      const newChunks = [...current.chunks];
      if (!newChunks[index - 1]) {
        newChunks[index - 1] = data;
      }
      const received = newChunks.filter(Boolean).length;
      
      const newTransfers = { ...state.incomingTransfers };
      
      if (received === total) {
        // Complete
        delete newTransfers[msgId];
        
        // Reassemble and save asynchronously
        const fullBase64 = newChunks.join("");
        db.messages.add({
          id: msgId,
          threadId: targetThread,
          sender: from,
          direction: "in",
          type: current.type,
          payload: fullBase64, // without data URI prefix as requested, we prepend it in UI
          timestamp: Date.now(),
          status: "delivered"
        }).then(() => {
           toast.success("Image received");
        }).catch(() => {});
        
      } else {
        newTransfers[msgId] = { ...current, chunks: newChunks, received };
      }
      
      return { incomingTransfers: newTransfers };
    });
  },
}));
