import { useState, useEffect, useRef } from "react";
import { serial } from "./serial";
import { useAppStore } from "@/store/useAppStore";
import { chunkString } from "./image";

export function useVideoStream(targetThread: string | null) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const intervalRef = useRef<number | null>(null);
  
  const startStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      setLocalStream(stream);
      setIsStreaming(true);
    } catch (e) {
      console.error(e);
    }
  };

  const stopStream = () => {
    if (localStream) {
      localStream.getTracks().forEach(t => t.stop());
    }
    setLocalStream(null);
    setIsStreaming(false);
    if (intervalRef.current) clearInterval(intervalRef.current);
  };

  useEffect(() => {
    if (localStream && videoRef.current) {
      videoRef.current.srcObject = localStream;
      videoRef.current.play().catch(() => {});
    }
  }, [localStream]);

  useEffect(() => {
    if (!isStreaming || !targetThread || !videoRef.current) return;
    
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 120;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    
    const sendFrame = async () => {
      if (!videoRef.current || !ctx || videoRef.current.readyState < 2) return;
      
      ctx.drawImage(videoRef.current, 0, 0, 160, 120);
      
      // Grayscale
      const imgData = ctx.getImageData(0, 0, 160, 120);
      for (let i = 0; i < imgData.data.length; i += 4) {
        const r = imgData.data[i];
        const g = imgData.data[i+1];
        const b = imgData.data[i+2];
        const gray = 0.299*r + 0.587*g + 0.114*b;
        imgData.data[i] = imgData.data[i+1] = imgData.data[i+2] = gray;
      }
      ctx.putImageData(imgData, 0, 0);
      
      const b64Full = canvas.toDataURL("image/jpeg", 0.2);
      const b64 = b64Full.split(",")[1];
      if (!b64) return;
      
      const chunks = chunkString(b64, 100);
      const frameId = Math.random().toString(36).substring(2, 8);
      const me = useAppStore.getState().myNodeId || "UNKNOWN";
      
      for (let i = 0; i < chunks.length; i++) {
        const payload = `VID|${me}|${targetThread}|${frameId}|${i+1}|${chunks.length}|${chunks[i]}`;
        await serial.write({ action: "transmit", payload });
        // strict 10ms pacing delay for hardware buffer safety
        await new Promise(r => setTimeout(r, 10));
      }
    };

    intervalRef.current = window.setInterval(sendFrame, 400); // 2.5 FPS target

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isStreaming, targetThread]);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  return { isStreaming, startStream, stopStream, videoRef };
}
