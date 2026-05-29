import { useEffect, useRef } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { MessageBubble, IncomingMediaSkeleton } from "./MessageBubble";
import { useTransmissionStore } from "@/store/useTransmissionStore";

export function ChatScroll({ thread, setLightbox }: { thread: string; setLightbox: (s: string) => void }) {
  const incoming = useTransmissionStore((s) => s.incomingTransfers);
  const messages =
    useLiveQuery(
      async () =>
        thread ? await db.messages.where("threadId").equals(thread).sortBy("timestamp") : [],
      [thread]
    ) ?? [];
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, Object.keys(incoming).length]);

  const incomingForThread = Object.entries(incoming).filter(([, v]) => v.from === thread);

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto px-4 py-4 space-y-3 relative"
      style={{
        backgroundImage:
          "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.04) 1px, transparent 0)",
        backgroundSize: "24px 24px",
      }}
    >
      {messages.length === 0 && incomingForThread.length === 0 && (
        <div className="h-full flex items-center justify-center text-neutral-600 text-xs uppercase tracking-widest font-mono">
          No messages in channel
        </div>
      )}
      {messages.map((m) => (
        <MessageBubble key={m.id} msg={m} onOpenImage={setLightbox} />
      ))}
      {incomingForThread.map(([id]) => (
        <IncomingMediaSkeleton key={id} id={id} />
      ))}
    </div>
  );
}
