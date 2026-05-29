import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { motion, AnimatePresence } from "framer-motion";
import { Radio, Signal, Battery, MapPin } from "lucide-react";
import { db } from "@/lib/db";
import { useAppStore } from "@/store/useAppStore";

function SignalBars({ rssi }: { rssi?: number }) {
  // -40 strong, -100 weak
  const level = rssi == null ? 0 : rssi > -60 ? 3 : rssi > -80 ? 2 : rssi > -95 ? 1 : 0;
  return (
    <div className="flex items-end gap-[2px] h-3">
      {[1, 2, 3].map((b) => (
        <div
          key={b}
          className={`w-[3px] ${b <= level ? "bg-orange-500" : "bg-neutral-700"}`}
          style={{ height: `${b * 33}%` }}
        />
      ))}
    </div>
  );
}

export function NodeRoster() {
  const nodes = useLiveQuery(() => db.nodes.orderBy("lastSeen").reverse().toArray(), []) ?? [];
  const { activeThread, setActiveThread, setSelectedNode } = useAppStore();
  const [, force] = useState(0);
  useEffect(() => {
    const i = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, []);

  const now = Date.now();
  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-neutral-800 flex items-center gap-2">
        <Radio className="w-4 h-4 text-orange-500" />
        <span className="text-xs uppercase tracking-widest text-neutral-400">Node Roster</span>
        <span className="ml-auto text-xs font-mono text-neutral-500">{nodes.length}</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {nodes.length === 0 && (
          <div className="p-6 text-xs text-neutral-600 text-center">
            No nodes detected. Awaiting beacon...
          </div>
        )}
        {nodes.map((n) => {
          const dt = now - n.lastSeen;
          const active = dt < 5 * 60_000;
          const pulse = dt < 10_000;
          const isActive = activeThread === n.id;
          return (
            <button
              key={n.id}
              onClick={() => {
                setActiveThread(n.id);
                setSelectedNode(n.id);
              }}
              className={`w-full text-left px-4 py-3 border-b border-neutral-900 hover:bg-neutral-900 transition-colors ${
                isActive ? "bg-neutral-900 border-l-2 border-l-orange-500" : ""
              }`}
            >
              <div className="flex items-center gap-2">
                <div className="relative flex h-2 w-2 items-center justify-center">
                  {pulse && (
                    <motion.div
                      className="absolute rounded-full bg-orange-500"
                      initial={{ opacity: 0.8, scale: 1 }}
                      animate={{ opacity: 0, scale: 3.5 }}
                      transition={{
                        duration: 1.5,
                        repeat: Infinity,
                        ease: "easeOut",
                      }}
                      style={{ width: "100%", height: "100%" }}
                    />
                  )}
                  <div
                    className={`relative rounded-full h-2 w-2 z-10 ${
                      active ? "bg-orange-500" : "bg-red-500"
                    }`}
                  />
                </div>
                <span className="text-sm text-white font-medium truncate">{n.id}</span>
                <span className="ml-auto">
                  <SignalBars rssi={n.rssi} />
                </span>
              </div>
              <div className="mt-1 text-[10px] font-mono text-neutral-500 truncate">{n.mac || "--:--:--:--:--:--"}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function NodeInspector() {
  const selected = useAppStore((s) => s.selectedNode);
  const node = useLiveQuery(
    async () => (selected ? await db.nodes.get(selected) : undefined),
    [selected]
  );
  const msgCount = useLiveQuery(
    async () => (selected ? await db.messages.where("threadId").equals(selected).count() : 0),
    [selected]
  ) ?? 0;

  if (!selected || !node) {
    return (
      <div className="p-4 text-xs text-neutral-600 text-center">
        Select a node to inspect telemetry.
      </div>
    );
  }
  return (
    <div className="p-4 space-y-3">
      <div>
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">Node ID</div>
        <div className="text-sm text-white font-mono">{node.id}</div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-widest text-neutral-500">MAC</div>
        <div className="text-sm text-orange-500 font-mono">{node.mac || "—"}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-neutral-900 border border-neutral-800 rounded p-2">
          <div className="flex items-center gap-1 text-[10px] text-neutral-500">
            <Signal className="w-3 h-3" /> RSSI
          </div>
          <div className={`text-sm font-mono ${node.rssi != null ? "text-white" : "text-neutral-600"}`}>
            {node.rssi != null ? `${node.rssi} dBm` : "N/A"}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded p-2">
          <div className="text-[10px] text-neutral-500">SNR</div>
          <div className={`text-sm font-mono ${node.snr != null ? "text-white" : "text-neutral-600"}`}>
            {node.snr != null ? `${node.snr} dB` : "N/A"}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded p-2">
          <div className="flex items-center gap-1 text-[10px] text-neutral-500">
            <Battery className="w-3 h-3" /> BATT
          </div>
          <div className={`text-sm font-mono ${node.battery != null ? "text-white" : "text-neutral-600"}`}>
            {node.battery != null ? `${node.battery}%` : "N/A"}
          </div>
        </div>
        <div className="bg-neutral-900 border border-neutral-800 rounded p-2">
          <div className="flex items-center gap-1 text-[10px] text-neutral-500">
            <MapPin className="w-3 h-3" /> GPS
          </div>
          <div className={`text-xs font-mono truncate ${node.gps != null ? "text-white" : "text-neutral-600"}`}>
            {node.gps != null ? node.gps : "N/A"}
          </div>
        </div>
      </div>
      <div className="bg-neutral-900 border border-neutral-800 rounded p-2">
        <div className="text-[10px] text-neutral-500">Total Messages</div>
        <div className="text-sm font-mono text-white">{msgCount}</div>
      </div>
      <div className="text-[10px] text-neutral-600">
        Last seen {Math.max(0, Math.round((Date.now() - node.lastSeen) / 1000))}s ago
      </div>
    </div>
  );
}

export function Terminal() {
  const log = useAppStore((s) => s.log);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);
  return (
    <div
      ref={scrollRef}
      className="h-full bg-neutral-950 border border-neutral-800 rounded p-2 overflow-y-auto font-mono text-[10px] leading-relaxed"
    >
      <AnimatePresence initial={false}>
        {log.map((l) => (
          <motion.div
            key={l.id}
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            className={
              l.dir === "rx"
                ? "text-green-400"
                : l.dir === "tx"
                ? "text-orange-400"
                : "text-neutral-500"
            }
          >
            <span className="text-neutral-600">[{l.dir.toUpperCase()}]</span> {l.text}
          </motion.div>
        ))}
      </AnimatePresence>
      {log.length === 0 && (
        <div className="text-neutral-700">// Serial bridge idle. Awaiting bytes...</div>
      )}
    </div>
  );
}
