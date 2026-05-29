import { toast } from "sonner";
import { db } from "./db";
import { useTransmissionStore } from "../store/useTransmissionStore";
import { useAppStore } from "../store/useAppStore";
import { chunkString, sleep } from "./image";
type SerialPortLike = any;

interface OutgoingImageState {
  resolveAck?: () => void;
  rejectAck?: (e: Error) => void;
  targetMac?: string;
}

interface VidFrame {
  frameId: string;
  chunks: string[];
  total: number;
  received: number;
  ts: number;
}

class SerialService {
  port: SerialPortLike | null = null;
  writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  buffer = "";
  decoder = new TextDecoder();
  encoder = new TextEncoder();
  pendingWifiAcks = new Map<string, OutgoingImageState>(); // key: targetNode
  vidBuffers = new Map<string, VidFrame>(); // key: fromId

  get supported() {
    return typeof navigator !== "undefined" && "serial" in navigator;
  }

  async getAuthorizedPorts(): Promise<SerialPortLike[]> {
    if (!this.supported) return [];
    try {
      // @ts-ignore
      return await navigator.serial.getPorts();
    } catch {
      return [];
    }
  }

  async connectToPort(port: SerialPortLike) {
    try {
      this.port = port;
      await this.port.open({ baudRate: 115200 });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      useAppStore.getState().setConnected(true);
      useAppStore.getState().pushLog("sys", "Serial port auto-reconnected @ 115200");
      toast.success("Serial Port Connected (115200 Baud)");
      this.readLoop();
      return true;
    } catch (e: any) {
      if (e.name === "NetworkError" || e.name === "SecurityError") {
        toast.error("COM Port locked by another application.");
      } else {
        toast.error("Connection failed: " + e.message);
      }
      return false;
    }
  }

  async connect() {
    if (!this.supported) {
      toast.error("Web Serial not supported in this browser");
      return false;
    }
    try {
      // @ts-ignore
      this.port = await (navigator as any).serial.requestPort();
      await this.port.open({ baudRate: 115200 });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      useAppStore.getState().setConnected(true);
      useAppStore.getState().pushLog("sys", "Serial port opened @ 115200");
      toast.success("Serial Port Connected (115200 Baud)");
      this.readLoop();
      return true;
    } catch (e: any) {
      if (e.name === "NetworkError" || e.name === "SecurityError") {
        toast.error("COM Port locked by another application.");
      } else {
        toast.error("Connection failed: " + e.message);
      }
      return false;
    }
  }

  async disconnect() {
    try {
      this.reader?.cancel();
      this.reader?.releaseLock();
      this.writer?.releaseLock();
      await this.port?.close();
    } catch {}
    this.port = null;
    this.reader = null;
    this.writer = null;
    useAppStore.getState().setConnected(false);
    useAppStore.getState().pushLog("sys", "Serial port closed");
    toast("Serial disconnected");
  }

  async readLoop() {
    if (!this.reader) return;
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) break;
        this.buffer += this.decoder.decode(value, { stream: true });
        let idx;
        while ((idx = this.buffer.indexOf("\n")) >= 0) {
          const line = this.buffer.slice(0, idx).trim();
          this.buffer = this.buffer.slice(idx + 1);
          if (line) this.handleLine(line);
        }
      }
    } catch (e: any) {
      useAppStore.getState().pushLog("sys", "Read error: " + e.message);
    } finally {
      useAppStore.getState().setConnected(false);
    }
  }

  async write(obj: Record<string, any>) {
    if (!this.writer) {
      toast.error("Not connected");
      return;
    }
    const line = JSON.stringify(obj) + "\n";
    useAppStore.getState().pushLog("tx", line.trim());
    await this.writer.write(this.encoder.encode(line));
  }

  private async handleLine(line: string) {
    useAppStore.getState().pushLog("rx", line);
    let msg: any;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    if (msg.status === "tx_success") {
      await useTransmissionStore.getState().handleTxSuccess();
    }
    if (msg.error) {
      await useTransmissionStore.getState().handleTxError(msg.error);
    }
    
    if (msg.type === "system" && msg.status === "ready") {
      useAppStore.getState().setIdentity(msg.nodeId, msg.mac);
      await this.upsertNode(msg.nodeId, msg.mac, { rssi: 0, snr: 0 }); // Register self
      toast.success(`Modem ready: ${msg.nodeId}`);
      return;
    }
    if (msg.type === "rx_packet") {
      if (msg.mac) await this.registerNodeFromMac(msg.mac, { rssi: msg.rssi, snr: msg.snr });
      await this.handlePayload(String(msg.payload ?? ""), { rssi: msg.rssi, snr: msg.snr, mac: msg.mac });
      return;
    }
    if (msg.type === "espnow_rx") {
      if (msg.mac) await this.registerNodeFromMac(msg.mac, {});
      await this.handlePayload(String(msg.payload ?? ""), { mac: msg.mac });
      return;
    }
  }

  private async registerNodeFromMac(mac: string, meta: { rssi?: number; snr?: number } = {}) {
    const existing = await db.nodes.where("mac").equals(mac).first();
    const now = Date.now();
    if (!existing) {
      const shortMac = mac.replace(/:/g, "").slice(-4).toUpperCase();
      const newId = `NODE_${shortMac}`;
      await db.nodes.put({
        id: newId,
        mac,
        lastSeen: now,
        status: "online",
        ...meta
      });
      toast.success(`New Node Discovered: ${newId}`);
    } else {
      if ((now - existing.lastSeen) < 2000 && meta.rssi === existing.rssi && meta.snr === existing.snr) {
        return;
      }
      await db.nodes.update(existing.id, { lastSeen: now, status: "online", ...meta });
    }
  }

  private async upsertNode(id: string, mac?: string, meta: { rssi?: number; snr?: number } = {}) {
    if (!id || !id.trim()) return;
    id = id.trim();
    
    if (mac) {
      const byMac = await db.nodes.where("mac").equals(mac).toArray();
      for (const node of byMac) {
        if (node.id !== id && node.id.startsWith("NODE_")) {
          await db.nodes.delete(node.id);
        }
      }
    }

    const existing = await db.nodes.get(id);
    const now = Date.now();

    if (existing && (now - existing.lastSeen) < 2000 && meta.rssi === existing.rssi && meta.snr === existing.snr) {
        return;
    }

    const next = {
      id,
      mac: mac ?? existing?.mac ?? "",
      lastSeen: now,
      status: "online" as const,
      rssi: meta.rssi ?? existing?.rssi,
      snr: meta.snr ?? existing?.snr,
      battery: existing?.battery,
      gps: existing?.gps,
      messagesSent: existing?.messagesSent ?? 0,
    };
    await db.nodes.put(next);
    if (!existing) toast.success(`New Node Discovered: ${mac || id}`);
  }

  private async handlePayload(payload: string, meta: { rssi?: number; snr?: number; mac?: string }) {
    const parts = payload.split("|");
    const tag = parts[0];
    const me = useAppStore.getState().myNodeId;

    if (tag === "TEXT") {
      // TEXT|fromId|toId|message
      const [, from, to, ...rest] = parts;
      const text = rest.join("|");
      await this.upsertNode(from, undefined, meta);
      if (!me || to === me || to === "ALL" || to === "FF:FF:FF:FF:FF:FF") {
        const targetThread = (to === "ALL" || to === "FF:FF:FF:FF:FF:FF") ? "FF:FF:FF:FF:FF:FF" : from;
        await db.messages.add({
          id: crypto.randomUUID(),
          threadId: targetThread,
          sender: from,
          direction: "in",
          type: "text",
          payload: text,
          timestamp: Date.now(),
          status: "delivered",
        });
      }
      return;
    }

    if (tag === "WIFI_REQ") {
      // WIFI_REQ|fromId|toId|fromMac
      const [, from, to, fromMac] = parts;
      await this.upsertNode(from, fromMac, meta);
      if (me && to === me) {
        toast("Wi-Fi Negotiating...");
        useAppStore.getState().setWifiActive(true);
        await this.write({ action: "wifi_mode", mode: "ON" });
        await this.write({
          action: "transmit",
          payload: `WIFI_ACK|${me}|${from}|${useAppStore.getState().myMac ?? ""}`,
        });
      }
      return;
    }

    if (tag === "WIFI_ACK") {
      // WIFI_ACK|fromId|toId|fromMac
      const [, from, to, fromMac] = parts;
      await this.upsertNode(from, fromMac, meta);
      if (me && to === me) {
        const pending = this.pendingWifiAcks.get(from);
        if (pending) {
          pending.targetMac = fromMac;
          pending.resolveAck?.();
        }
      }
      return;
    }

    if (tag === "IMG") {
      // IMG|FROM|TO|MSG_ID|INDEX|TOTAL_CHUNKS|<CHARS>
      const [, from, to, imgId, indexStr, totalStr, ...dataParts] = parts;
      const data = dataParts.join("|");
      await this.upsertNode(from, meta.mac, meta);
      if (!me || to === me || to === "ALL" || to === "FF:FF:FF:FF:FF:FF") {
        const targetThread = (to === "ALL" || to === "FF:FF:FF:FF:FF:FF") ? "FF:FF:FF:FF:FF:FF" : from;
        useTransmissionStore
          .getState()
          .handleIncomingChunk(imgId, from, Number(indexStr), Number(totalStr), data, targetThread);
      }
      return;
    }

    if (tag === "VID_FILE") {
      // VID_FILE|FROM|TO|MSG_ID|INDEX|TOTAL_CHUNKS|<CHARS>
      const [, from, to, imgId, indexStr, totalStr, ...dataParts] = parts;
      const data = dataParts.join("|");
      await this.upsertNode(from, meta.mac, meta);
      if (!me || to === me || to === "ALL" || to === "FF:FF:FF:FF:FF:FF") {
        const targetThread = (to === "ALL" || to === "FF:FF:FF:FF:FF:FF") ? "FF:FF:FF:FF:FF:FF" : from;
        useTransmissionStore
          .getState()
          .handleIncomingChunk(imgId, from, Number(indexStr), Number(totalStr), data, targetThread, "video");
      }
      return;
    }

  }

  async sendText(to: string, text: string) {
    const me = useAppStore.getState().myNodeId ?? "ME";
    const id = crypto.randomUUID();
    await db.messages.add({
      id,
      threadId: to,
      sender: me,
      direction: "out",
      type: "text",
      payload: text,
      timestamp: Date.now(),
      status: "sending",
    });
    await this.write({ action: "transmit", payload: `TEXT|${me}|${to}|${text}` });
    await db.messages.update(id, { status: "sent" });
  }

  async sendImage(to: string, chunks: string[]) {
    const me = useAppStore.getState().myNodeId ?? "ME";
    const msgId = crypto.randomUUID();

    await db.messages.add({
      id: msgId,
      threadId: to,
      sender: me,
      direction: "out",
      type: "image",
      payload: chunks.join(""), // store complete base64 immediately for local rendering
      timestamp: Date.now(),
      status: "sending",
      progress: 0,
    });

    useTransmissionStore.getState().enqueueTransmission(msgId, to, chunks, "image");
  }

  async sendVideo(to: string, chunks: string[]) {
    const me = useAppStore.getState().myNodeId ?? "ME";
    const msgId = crypto.randomUUID();

    await db.messages.add({
      id: msgId,
      threadId: to,
      sender: me,
      direction: "out",
      type: "video",
      payload: chunks.join(""),
      timestamp: Date.now(),
      status: "sending",
      progress: 0,
    });

    useTransmissionStore.getState().enqueueTransmission(msgId, to, chunks, "video");
  }
}

export const serial = new SerialService();
