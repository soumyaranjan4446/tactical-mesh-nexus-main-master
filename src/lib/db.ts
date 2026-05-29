import Dexie, { type Table } from "dexie";

export interface NodeRow {
  id: string;
  mac: string;
  lastSeen: number;
  status: "online" | "offline";
  rssi?: number;
  snr?: number;
  battery?: number;
  gps?: string;
  messagesSent?: number;
}

export interface MessageRow {
  id: string;
  threadId: string; // remote node id
  sender: string; // node id of sender ("me" for self)
  direction: "out" | "in";
  type: "text" | "image" | "video";
  payload: string; // text or base64 (no data URI prefix)
  timestamp: number;
  status: "sending" | "sent" | "delivered" | "failed";
  progress?: number; // 0..1 for image transfer
}

class TacticalDB extends Dexie {
  nodes!: Table<NodeRow, string>;
  messages!: Table<MessageRow, string>;

  constructor() {
    super(`tactical_c2_${typeof window !== "undefined" ? window.location.port : "default"}`);
    this.version(1).stores({
      nodes: "id, mac, lastSeen",
      messages: "id, threadId, timestamp",
    });
  }
}

export const db = new TacticalDB();
