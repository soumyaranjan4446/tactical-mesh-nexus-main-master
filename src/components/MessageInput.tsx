import { useMemo, useRef, useState } from "react";
import { Paperclip, Send, X, Loader2 } from "lucide-react";
import { processMedia, chunkString } from "@/lib/mediaProcessor";
import { serial } from "@/lib/serial";
import { toast } from "sonner";
import { useTransmissionStore } from "@/store/useTransmissionStore";

export function MessageInput({ thread }: { thread: string }) {
  const [text, setText] = useState("");
  const [attached, setAttached] = useState<{ file: File; b64: string; type: "image" | "video" } | null>(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const isTransmitting = useTransmissionStore((s) => s.isTransmitting);
  const outgoingQueue = useTransmissionStore((s) => s.outgoingQueue);
  const currentTx = outgoingQueue[0];

  const payloadStats = useMemo(() => {
    if (attached) {
      const bytes = Math.round((attached.b64.length * 3) / 4);
      // Max chunk size is 150 to stay under ESP-NOW 250 byte hardware limit (including metadata)
      const chunkSize = 150;
      const chunks = Math.ceil(attached.b64.length / chunkSize);
      return { bytes, chunks, type: "media" };
    }
    const bytes = new Blob([text]).size;
    return { bytes, chunks: 1, type: "text" };
  }, [text, attached]);

  async function handleAttach(f: File) {
    if (f.type.startsWith("video/")) {
      if (f.size > 25 * 1024 * 1024) {
        toast.error("File exceeds Wi-Fi payload limit (25MB max).");
        return;
      }
      setSending(true);
      try {
        const reader = new FileReader();
        reader.onload = (e) => {
          const res = e.target?.result as string;
          const b64 = res.split(",")[1] ?? "";
          setAttached({ file: f, b64, type: "video" });
          toast(`Video ready → ${Math.round((b64.length * 3) / 4 / 1024)} KB`);
          setSending(false);
        };
        reader.onerror = () => {
          toast.error("Video processing failed");
          setSending(false);
        };
        reader.readAsDataURL(f);
      } catch (e) {
        toast.error("Video processing failed");
        setSending(false);
      }
      return;
    }

    try {
      const b64 = await processMedia(f);
      setAttached({ file: f, b64, type: "image" });
      toast(`Media compressed → ${Math.round((b64.length * 3) / 4 / 1024)} KB`);
    } catch (e: any) {
      toast.error("Compression failed");
    }
  }

  async function handleSend() {
    if (!thread || sending) return;
    if (attached) {
      setSending(true);
      try {
        if (attached.type === "video") {
          const chunks = chunkString(attached.b64, 150);
          await serial.sendVideo(thread, chunks);
        } else {
          const chunks = chunkString(attached.b64, 150);
          await serial.sendImage(thread, chunks);
        }
        setAttached(null);
      } finally {
        setSending(false);
      }
      return;
    }
    if (!text.trim()) return;
    setSending(true);
    try {
      await serial.sendText(thread, text.trim());
      setText("");
    } finally {
      setSending(false);
    }
  }

  // Payload Estimator Logic
  let statusText = null;
  let statusColor = "text-orange-500/80";
  if (isTransmitting && currentTx) {
    statusText = currentTx.type === "video"
      ? `UPLINKING VIDEO: ${currentTx.currentIndex} / ${currentTx.chunks.length} CHUNKS`
      : `TRANSMITTING: ${currentTx.currentIndex} / ${currentTx.chunks.length} CHUNKS`;
    statusColor = "text-orange-500";
  } else if (attached) {
    statusText = `Payload: ${(payloadStats.bytes / 1024).toFixed(1)} KB | Est. Chunks: ${payloadStats.chunks}`;
  }

  return (
    <div className="border-t border-neutral-800 bg-neutral-950 p-3 shrink-0">
      {statusText && (
        <div className={`mb-2 text-[10px] font-mono uppercase ${statusColor} tracking-widest`}>
          {statusText}
        </div>
      )}

      {attached && (
        <div className="mb-2 flex items-center gap-2 p-2 bg-neutral-900 border border-neutral-800 rounded">
          {attached.type === "image" ? (
            <img
              src={`data:image/jpeg;base64,${attached.b64}`}
              className="w-10 h-10 object-cover rounded"
              alt=""
            />
          ) : (
            <video
              src={`data:video/mp4;base64,${attached.b64}`}
              className="w-10 h-10 object-cover rounded"
              muted
            />
          )}
          <div className="text-xs font-mono text-neutral-400 flex-1 truncate">
            {attached.file.name}
          </div>
          <button onClick={() => setAttached(null)} className="text-neutral-500 hover:text-red-500 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex items-end gap-2">
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.[0]) handleAttach(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          className="p-2 text-neutral-400 hover:text-orange-500 transition-colors shrink-0"
          title="Attach Media"
        >
          <Paperclip className="w-5 h-5" />
        </button>
        <div className="flex-1">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={attached ? "Media queued for ARQ transmission..." : "Transmit over LoRa..."}
            rows={1}
            disabled={!!attached}
            className="w-full resize-none bg-neutral-900 border-none rounded px-3 py-2 text-sm text-white placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-orange-500/60 font-mono disabled:opacity-50 min-h-[40px] max-h-[120px]"
            style={{
               fieldSizing: "content"
            } as any}
          />
        </div>
        <button
          onClick={handleSend}
          disabled={sending || (!text.trim() && !attached)}
          className={`p-2.5 rounded shrink-0 transition-colors ${
             text.trim() || attached
               ? "bg-orange-500 text-black hover:bg-orange-400"
               : "bg-neutral-800 text-neutral-600"
          }`}
        >
          {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
        </button>
      </div>
    </div>
  );
}
