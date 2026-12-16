"use client";

import { useState, useRef } from "react";
import { ScanLine, MapPin } from "lucide-react";

export function LocationQrPinger() {
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  async function startScan() {
    setScanning(true);
    setStatus(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      const { default: jsQR } = await import("jsqr");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;
      const tick = async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) { requestAnimationFrame(tick); return; }
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        ctx.drawImage(videoRef.current, 0, 0);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(img.data, img.width, img.height);
        if (code?.data) {
          try {
            const parsed = JSON.parse(code.data);
            if (parsed.latitude && parsed.longitude) {
              const r = await fetch("/api/operator/location", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ latitude: parsed.latitude, longitude: parsed.longitude, accuracy_m: 0 }),
              });
              if (r.ok) setStatus("Location pinged via QR");
              else setStatus("Ping failed");
            } else {
              setStatus("QR missing coordinates");
            }
          } catch {
            setStatus("Invalid QR payload");
          }
          stopScan();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch {
      setScanning(false);
      setStatus("Camera unavailable");
    }
  }

  function stopScan() {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    setScanning(false);
  }

  return (
    <div className="rounded-2xl border border-border bg-bg-surface p-4 space-y-2">
      <div className="flex items-center gap-2">
        <MapPin className="size-4 text-action-primary" aria-hidden />
        <h3 className="text-sm font-semibold text-text-primary">Scan location QR to ping</h3>
      </div>
      <button
        type="button"
        onClick={startScan}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-bg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <ScanLine className="size-4" aria-hidden /> Scan
      </button>
      {status && <p className="text-xs text-text-muted">{status}</p>}
      {scanning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
          <video ref={videoRef} className="max-h-[70vh] rounded-lg" playsInline muted />
          <button type="button" onClick={stopScan} className="absolute right-4 top-4 inline-flex min-h-11 items-center rounded-lg bg-bg-surface px-3 py-2 text-sm font-semibold text-text-primary shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring">Stop</button>
        </div>
      )}
    </div>
  );
}
