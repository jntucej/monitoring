"use client";

/**
 * Shared operational primitives for the Supervisor Command Centre.
 * Kept dependency-light (lucide icons only) so they compose with the
 * existing supervisor views without pulling a second design system.
 */

import { useEffect, useRef, useState } from "react";

export type PostState =
  | "available"
  | "assigned"
  | "awaiting_arrival"
  | "occupied"
  | "handover_pending"
  | "overdue"
  | "uncovered"
  | "temporarily_unavailable";

export const POST_STATE_META: Record<
  PostState,
  { label: string; dot: string; badge: string; ring?: string }
> = {
  available: { label: "Available", dot: "bg-action-primary", badge: "bg-action-primary/10 text-action-primary" },
  assigned: { label: "Assigned", dot: "bg-action-info", badge: "bg-action-info/10 text-action-info" },
  awaiting_arrival: { label: "Awaiting arrival", dot: "bg-action-warning", badge: "bg-action-warning/10 text-action-warning" },
  occupied: { label: "Occupied", dot: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-600" },
  handover_pending: { label: "Handover pending", dot: "bg-violet-500", badge: "bg-violet-500/10 text-violet-600" },
  overdue: { label: "Overdue", dot: "bg-action-danger", badge: "bg-action-danger/10 text-action-danger" },
  uncovered: { label: "Uncovered", dot: "bg-action-danger", badge: "bg-action-danger/10 text-action-danger", ring: "ring-1 ring-action-danger/40" },
  temporarily_unavailable: { label: "Unavailable", dot: "bg-text-muted", badge: "bg-bg-elevated text-text-muted" },
};

/** Count-up/down timer from a fixed server-recorded start timestamp.
 *  The underlying start time is never rewritten — only the display
 *  advances (Part 2.2 requirement). */
export function useElapsedTimer(startedAt: string | null, nowTickMs = 30_000) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), nowTickMs);
    return () => clearInterval(id);
  }, [nowTickMs]);
  if (!startedAt) return null;
  return Math.max(0, Math.floor((nowMs - new Date(startedAt).getTime()) / 1000));
}

export function formatElapsed(totalSec: number | null): string {
  if (totalSec == null || Number.isNaN(totalSec)) return "—";
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

/** Occupancy KPI strip values. `tone` drives the number's color. */
export function KpiStat({
  label,
  value,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string | number;
  tone?: "ok" | "warn" | "bad" | "neutral" | "info";
  hint?: string;
}) {
  const toneCls =
    tone === "bad"
      ? "text-action-danger"
      : tone === "warn"
        ? "text-action-warning"
        : tone === "ok"
          ? "text-emerald-600"
          : tone === "info"
            ? "text-action-info"
            : "text-text-primary";
  return (
    <div className="surface-card flex min-w-0 flex-col gap-1 bg-bg-surface p-3">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
        {label}
      </span>
      <span className={`text-xl font-extrabold leading-none ${toneCls}`}>{value}</span>
      {hint ? <span className="text-[10px] text-text-muted">{hint}</span> : null}
    </div>
  );
}

/**
 * BarcodeDetector-based scanner with manual-entry fallback. No
 * experimental-API-only dependency: if the browser lacks the detector or the
 * camera permission is denied, the operator can type the token. Part 3.2.
 */
export function useQrScanner(onResult: (text: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState<
    "idle" | "requesting" | "scanning" | "denied" | "unsupported"
  >("idle");
  const [manual, setManual] = useState("");

  const start = async () => {
    if (status === "scanning") return;
    setStatus("requesting");
    const Detector =
      (window as unknown as { BarcodeDetector?: new (opts?: unknown) => { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } })
        ?.BarcodeDetector;
    if (!Detector) {
      setStatus("unsupported");
      return;
    }
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
    } catch {
      setStatus("denied");
      return;
    }
    const detector = new Detector({
      formats: ["qr_code"],
    } as ConstructorParameters<typeof Detector>[0]);
    const video = videoRef.current;
    if (video) {
      video.srcObject = stream;
      await video.play().catch(() => undefined);
      setStatus("scanning");
    }
    let stopped = false;
    const tick = async () => {
      if (stopped || !video) return;
      try {
        const codes = await detector.detect(video);
        const first = codes[0]?.rawValue;
        if (first) {
          stopped = true;
          onResult(first);
          return;
        }
      } catch {
        // frame not decodable — keep trying
      }
      if (!stopped) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Cleanup handled by stop() — keep the stream on the ref so a re-open
    // does not re-prompt.
    (video as unknown as { __qrStream?: MediaStream }).__qrStream = stream;
  };

  const stop = () => {
    const video = videoRef.current;
    const stream = (video as unknown as { __qrStream?: MediaStream } | null)?.__qrStream;
    stream?.getTracks().forEach((t) => t.stop());
    if (video) video.srcObject = null;
    setStatus("idle");
  };

  const submitManual = () => {
    const v = manual.trim();
    if (!v) return;
    onResult(v);
    setManual("");
  };

  return { videoRef, status, start, stop, manual, setManual, submitManual };
}
