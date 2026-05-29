import { motion } from "framer-motion";
import { MessageRow } from "@/lib/db";
import { Loader2 } from "lucide-react";
import { useTransmissionStore } from "@/store/useTransmissionStore";

export function MessageBubble({ msg, onOpenImage }: { msg: MessageRow; onOpenImage: (b64: string) => void }) {
  const mine = msg.direction === "out";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className={`flex ${mine ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[70%] rounded-lg px-3 py-2 border ${
          mine
            ? "bg-orange-500/10 border-orange-500/40 text-white"
            : "bg-neutral-900 border-neutral-800 text-neutral-100"
        }`}
      >
        {msg.type === "text" && (
          <div className="text-sm whitespace-pre-wrap break-words">{msg.payload}</div>
        )}
        {msg.type === "image" && (
          <button
            onClick={() => onOpenImage(msg.payload)}
            className="relative block group overflow-hidden rounded"
          >
            <img
              src={`data:image/jpeg;base64,${msg.payload}`}
              alt="img"
              className="object-cover w-48 h-48 grayscale-[20%]"
            />
            <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/40 backdrop-blur text-white">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </div>
          </button>
        )}
        {msg.type === "video" && (
          <div className="relative block overflow-hidden rounded-lg border border-neutral-800">
            <video
              controls
              muted
              src={`data:video/mp4;base64,${msg.payload}`}
              className="w-full max-w-sm"
            />
            <div className="absolute top-2 right-2 px-1.5 py-0.5 rounded text-[10px] font-mono bg-black/60 backdrop-blur text-white z-10">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </div>
          </div>
        )}
        
        <div className="mt-1 flex items-center gap-2 justify-end">
          {msg.type === "text" && (
            <span className="text-[10px] font-mono text-neutral-500">
              {new Date(msg.timestamp).toLocaleTimeString()}
            </span>
          )}
          {mine && (
            <span
              className={`text-[10px] font-mono uppercase tracking-widest ${
                msg.status === "failed"
                  ? "text-red-500"
                  : msg.status === "delivered"
                  ? "text-orange-500"
                  : "text-neutral-500"
              }`}
            >
              {msg.status}
            </span>
          )}
        </div>
        
        {/* Outgoing progress */}
        {(msg.type === "image" || msg.type === "video") && (msg.status === "sending" || (msg.progress !== undefined && msg.progress < 1)) && (
          <div className="mt-2 h-1 w-full bg-neutral-800 rounded overflow-hidden">
            <motion.div
              className="h-full bg-orange-500"
              animate={{ width: `${Math.round((msg.progress ?? 0) * 100)}%` }}
              transition={{ duration: 0.2 }}
            />
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function IncomingMediaSkeleton({ id }: { id: string }) {
  const transfer = useTransmissionStore((s) => s.incomingTransfers[id]);
  if (!transfer) return null;
  const pct = transfer.total ? Math.round((transfer.received / transfer.total) * 100) : 0;
  
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
      <div className="relative w-48 h-48 rounded-lg border border-neutral-800 bg-neutral-900 overflow-hidden flex flex-col p-3">
        <div className="absolute inset-0 grid grid-cols-6 grid-rows-6 opacity-20 pointer-events-none">
          {Array.from({ length: 36 }).map((_, i) => (
            <div key={i} className="border border-neutral-800" />
          ))}
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center z-10">
          <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
          <div className="mt-2 text-xs font-mono text-orange-500">{pct}%</div>
          <div className="text-[10px] font-mono text-neutral-500 mt-1">
            {transfer.received} / {transfer.total} CHUNKS
          </div>
        </div>
        
        <div className="mt-auto z-10 h-1 w-full bg-neutral-800 rounded overflow-hidden">
          <motion.div
            className="h-full bg-orange-500"
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.2 }}
          />
        </div>
      </div>
    </motion.div>
  );
}
