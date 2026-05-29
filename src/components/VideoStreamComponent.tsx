import { useEffect, useState, useRef } from "react";
import { useVideoStream } from "@/lib/videoStreamer";
import { useAppStore } from "@/store/useAppStore";
import { Video, VideoOff, Activity } from "lucide-react";

export function VideoStreamComponent({ targetThread }: { targetThread: string }) {
  const { isStreaming, startStream, stopStream, videoRef } = useVideoStream(targetThread);
  const incomingVideo = useAppStore(s => s.incomingVideo[targetThread]);
  const [fps, setFps] = useState(0);
  const lastFrameTime = useRef(Date.now());
  const [glitch, setGlitch] = useState(false);
  
  useEffect(() => {
    if (incomingVideo) {
      const now = Date.now();
      const delta = now - lastFrameTime.current;
      setFps(Math.round(1000 / Math.max(1, delta)));
      lastFrameTime.current = now;
      setGlitch(false);
      
      const t = setTimeout(() => setGlitch(true), 1500);
      return () => clearTimeout(t);
    }
  }, [incomingVideo]);

  return (
    <div className="flex flex-col gap-2 p-2 bg-neutral-900 border-b border-white/5 relative h-64 overflow-hidden shrink-0">
      <div className="flex justify-between items-center z-10 relative">
        <span className="text-xs font-mono text-orange-500 font-bold tracking-widest flex items-center gap-2">
          <Activity className="w-4 h-4 animate-pulse" />
          TACTICAL VIDEO FEED
        </span>
        <button
          onClick={isStreaming ? stopStream : startStream}
          className={`flex items-center gap-2 px-3 py-1 rounded text-xs font-mono tracking-widest border transition-colors ${
            isStreaming ? "border-red-500/50 text-red-500 bg-red-500/10" : "border-white/20 text-white/70 hover:bg-white/10"
          }`}
        >
          {isStreaming ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
          {isStreaming ? "TX: LIVE" : "START TX"}
        </button>
      </div>

      <div className="relative w-full h-full flex items-center justify-center bg-black rounded border border-white/10 overflow-hidden">
        {incomingVideo ? (
          <img 
            src={`data:image/jpeg;base64,${incomingVideo}`} 
            className={`w-full h-full object-contain transition-all duration-75 ${glitch ? "grayscale contrast-150 brightness-150 mix-blend-screen opacity-50" : ""}`}
            style={{ filter: glitch ? 'url(#noise) blur(2px)' : 'none' }}
          />
        ) : (
          <span className="text-xs font-mono text-neutral-600 uppercase tracking-widest">Awaiting Signal...</span>
        )}
        
        {incomingVideo && (
          <div className="absolute top-2 left-2 text-[10px] font-mono text-orange-500 bg-black/60 px-1 py-0.5 rounded border border-orange-500/20">
            INCOMING STREAM // 160x120 GRAYSCALE // {fps} FPS
          </div>
        )}
        
        <div className={`absolute bottom-2 right-2 w-24 h-18 bg-black border border-white/20 overflow-hidden rounded ${!isStreaming ? "hidden" : ""}`}>
          <video ref={videoRef} className="w-full h-full object-cover grayscale" muted autoPlay playsInline />
          <div className="absolute bottom-0 left-0 bg-red-500/80 text-white text-[8px] font-mono px-1">TX</div>
        </div>
      </div>
      
      <svg className="hidden">
        <filter id="noise">
          <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/>
          <feColorMatrix type="matrix" values="1 0 0 0 0, 0 1 0 0 0, 0 0 1 0 0, 0 0 0 0.3 0" />
        </filter>
      </svg>
    </div>
  );
}
