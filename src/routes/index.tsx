import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import { Plug, PlugZap, Terminal as TerminalIcon, Activity } from "lucide-react";
import { serial } from "@/lib/serial";
import { useAppStore } from "@/store/useAppStore";
import { NodeRoster, NodeInspector, Terminal } from "@/components/Sidebar";
import { TacticalFeed } from "@/components/TacticalFeed";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TACTICAL C2 — LoRa/ESP-NOW Command Center" },
      { name: "description", content: "Tactical Command & Control bridge for ESP32 LoRa + ESP-NOW dual-plane modems." },
    ],
  }),
  component: Index,
});

function ConnectButton() {
  const connected = useAppStore((s) => s.connected);
  const [authorizedPorts, setAuthorizedPorts] = useState<any[]>([]);

  useEffect(() => {
    serial.getAuthorizedPorts().then(setAuthorizedPorts);
  }, []);

  const handleReconnect = async () => {
    if (authorizedPorts.length > 0) {
      await serial.connectToPort(authorizedPorts[0]);
    }
  };

  if (connected) {
    return (
      <button
        onClick={() => serial.disconnect()}
        className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest border transition-colors border-orange-500/40 bg-orange-500/10 text-orange-500 hover:bg-orange-500/20"
      >
        <PlugZap className="w-3.5 h-3.5" />
        Connected
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {authorizedPorts.length > 0 && (
        <button
          onClick={handleReconnect}
          className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest border transition-colors border-orange-500/40 bg-orange-500/10 text-orange-500 hover:bg-orange-500/20 animate-pulse"
        >
          <PlugZap className="w-3.5 h-3.5" />
          Reconnect Port
        </button>
      )}
      <button
        onClick={() => serial.connect()}
        className="flex items-center gap-2 px-3 py-1.5 rounded text-xs font-mono uppercase tracking-widest border transition-colors border-red-500/40 bg-red-500/10 text-red-500 hover:bg-red-500/20"
      >
        <Plug className="w-3.5 h-3.5" />
        Connect Serial
      </button>
    </div>
  );
}

function Index() {
  const { connected, myNodeId, myMac, wifiActive } = useAppStore();

  useEffect(() => {
    // mark stale nodes offline periodically would go here; kept simple
  }, []);

  return (
    <div className="h-screen w-screen bg-black text-white overflow-hidden flex flex-col">
      {/* Top bar */}
      <header className="h-12 border-b border-neutral-800 bg-neutral-950 flex items-center px-4 gap-4 shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-orange-500 flex items-center justify-center">
            <Activity className="w-4 h-4 text-black" />
          </div>
          <div>
            <div className="text-xs font-bold tracking-widest">TACTICAL C2</div>
            <div className="text-[9px] font-mono text-neutral-500 -mt-0.5">LoRa · ESP-NOW BRIDGE</div>
          </div>
        </div>

        <div className="ml-6 flex items-center gap-4 text-[10px] font-mono">
          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-orange-500" : "bg-red-500"}`} />
            <span className="text-neutral-400 uppercase">{connected ? "LINK UP" : "LINK DOWN"}</span>
          </div>
          {myNodeId && (
            <>
              <div className="text-neutral-600">|</div>
              <div className="text-neutral-400">NODE: <span className="text-white">{myNodeId}</span></div>
              <div className="text-neutral-400">MAC: <span className="text-orange-500">{myMac}</span></div>
            </>
          )}
          {wifiActive && (
            <div className="text-orange-500 animate-pulse">● ESP-NOW ACTIVE</div>
          )}
        </div>

        <div className="ml-auto">
          <ConnectButton />
        </div>
      </header>

      {/* 3-pane layout */}
      <div className="flex-1 flex min-h-0">
        {/* Left */}
        <aside className="w-[20%] border-r border-neutral-800 bg-neutral-950 min-h-0 flex flex-col shrink-0">
          <NodeRoster />
        </aside>

        {/* Center */}
        <main className="w-[55%] min-h-0 bg-neutral-950/40 flex flex-col shrink-0">
          <TacticalFeed />
        </main>

        {/* Right */}
        <aside className="w-[25%] border-l border-neutral-800 bg-neutral-950 flex flex-col min-h-0 shrink-0">
          <div className="px-3 py-2 border-b border-neutral-800 flex items-center gap-2">
            <TerminalIcon className="w-3.5 h-3.5 text-green-400" />
            <span className="text-[10px] uppercase tracking-widest text-neutral-400">Serial Bridge</span>
          </div>
          <div className="flex-1 p-2 min-h-0">
            <Terminal />
          </div>
          <div className="border-t border-neutral-800">
            <div className="px-3 py-2 border-b border-neutral-800">
              <span className="text-[10px] uppercase tracking-widest text-neutral-400">Node Inspector</span>
            </div>
            <div className="max-h-[40vh] overflow-y-auto">
              <NodeInspector />
            </div>
          </div>
        </aside>
      </div>

      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#0a0a0a",
            border: "1px solid #262626",
            color: "#fff",
            fontFamily: "ui-monospace, SFMono-Regular, monospace",
            fontSize: "12px",
          },
        }}
      />
    </div>
  );
}
