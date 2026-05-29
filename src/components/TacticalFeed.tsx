import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useAppStore } from "@/store/useAppStore";
import { ChatScroll } from "./ChatScroll";
import { MessageInput } from "./MessageInput";


export function TacticalFeed() {
  const selectedThread = useAppStore((s) => s.activeThread);
  const thread = selectedThread || "FF:FF:FF:FF:FF:FF";
  const displayTitle = selectedThread ? thread : "GLOBAL BROADCAST";
  const displaySubtitle = selectedThread ? "TACTICAL FEED · SECURE" : "FF:FF:FF:FF:FF:FF";

  const [lightbox, setLightbox] = useState<string | null>(null);

  return (
    <div className="flex flex-col h-full relative bg-neutral-950/40">
      {/* Header */}
      <div className="px-4 py-3 border-b border-neutral-800 flex items-center gap-3 bg-neutral-950 shrink-0">
        <div className="w-8 h-8 rounded bg-orange-500/10 border border-orange-500/40 flex items-center justify-center shrink-0">
          <span className="text-orange-500 text-xs font-mono">
            {selectedThread ? thread.slice(0, 2).toUpperCase() : "GL"}
          </span>
        </div>
        <div className="min-w-0">
          <div className="text-sm text-white font-medium truncate">{displayTitle}</div>
          <div className="text-[10px] font-mono text-neutral-500 truncate">{displaySubtitle}</div>
        </div>
      </div>

      {/* Message List Render Area */}
      <ChatScroll thread={thread} setLightbox={setLightbox} />

      {/* The Tactical Message Input */}
      <MessageInput thread={thread} />

      {/* Lightbox */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex items-center justify-center"
            onClick={() => setLightbox(null)}
          >
            <button
              onClick={() => setLightbox(null)}
              className="absolute top-4 right-4 p-2 text-white hover:text-orange-500"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={`data:image/jpeg;base64,${lightbox}`}
              className="max-w-[90vw] max-h-[90vh] object-contain"
              alt="full"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
