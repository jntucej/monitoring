"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Camera, CheckCircle2, KeyRound, Loader2, ScanLine, Timer, XCircle,
} from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { SectionCard } from "@/components/shared/SectionCard";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

interface VerifyResult {
  ok: true;
  tokenId: string;
  userId: string;
  name: string;
  uniqueId: string;
  itemIds: string[];
  itemLabels: string[];
  method: "QR" | "MANUAL";
  expiresAt: string;
}





type Step =
  | { kind: "idle" }
  | { kind: "scanning" }
  | { kind: "verifying" }
  | { kind: "ready"; result: VerifyResult; token: string | null; mode: "QR" | "MANUAL" | "ROT" }
  | { kind: "error"; message: string; code: string };

/**
 * Serving-counter UI for the special-event meal token:
 *  - Scan the student's QR token (single-use, signed), or
 *  - Enter roll + 6-character manual code.
 * Verify is non-destructive; "Serve meal" atomically consumes the token.
 */
export function TokenVerifier({ eventId }: { eventId: string }) {
  const addToast = useUIStore((s) => s.addToast);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [mode, setMode] = useState<"QR" | "MANUAL" | "ROT">("QR");
  const [roll, setRoll] = useState("");
  const [code, setCode] = useState("");
  // The verify mode the counter is currently holding, so the follow-up "serve"
  // re-sends the SAME mode + code the student presented (a ROT verify must
  // consume via ROT, not fall back to MANUAL with a code the student didn't
  // actually show).
  const usedModeRef = useRef<"QR" | "MANUAL" | "ROT" | null>(null);

  // Direct camera scan (opaque token — NOT the gate roll normalizer).
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastScanRef = useRef(0);
  const scanningRef = useRef(false);

  const stopCamera = useCallback(() => {
    scanningRef.current = false;
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const openCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      scanningRef.current = true;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const tick = () => {
        if (!scanningRef.current || !videoRef.current || !canvasRef.current) return;
        const v = videoRef.current;
        const c = canvasRef.current;
        if (v.readyState === 4 && c.width > 0) {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const img = ctx.getImageData(0, 0, c.width, c.height);
            const now = Date.now();
            if (now - lastScanRef.current > 150) {
              const detected = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
              if (detected?.data) {
                lastScanRef.current = now;
                const qrToken = detected.data;
                stopCamera();
                setStep({ kind: "verifying" });
                void verify("QR", qrToken);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      addToast({ message: "Camera unavailable — use manual code", variant: "error" });
      stopCamera();
    }
  }, [stopCamera, addToast]);

  useEffect(() => () => { stopCamera(); }, [stopCamera]);

  const verify = useCallback(
    async (m: "QR" | "MANUAL" | "ROT", qrToken?: string) => {
      setStep({ kind: "verifying" });
      try {
        const payload: Record<string, unknown> = { mode: m, serve: false };
        if (m === "QR") payload.qrToken = qrToken;
        else if (m === "ROT") { payload.roll = roll; payload.rotatingCode = code; }
        else { payload.roll = roll; payload.manualCode = code; }
        const res = await fetch(`/api/mess/special-events/${eventId}/token/verify`, {
          method: "POST",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const body = await res.json().catch(() => null);
        if (!res.ok || body?.data == null) {
          const err = body?.message ?? "Verification failed";
          const c = body?.error ?? "VERIFY_FAILED";
          setStep({ kind: "error", code: String(c), message: err });
          return;
        }
        if (body?.data == null) {
          const err = body?.message ?? "Verification failed";
          const c = body?.error ?? "VERIFY_FAILED";
          setStep({ kind: "error", code: String(c), message: err });
          return;
        }
        const r = body.data.result as VerifyResult;
        usedModeRef.current = m;
        setStep({ kind: "ready", result: r, token: m === "QR" ? qrToken ?? null : null, mode: m });
      } catch (e) {
        setStep({ kind: "error", code: "NETWORK", message: e instanceof Error ? e.message : "Network error" });
      }
    },
    [addToast, eventId, roll, code],
  );

  const serve = async () => {
    if (step.kind !== "ready") return;
    setStep({ kind: "verifying" });
    try {
      // Re-send the EXACT mode + code the student presented, so a ROT verify
      // consumes via the rotating-code path (re-checked against the current
      // minute server-side before the atomic consume).
      const m: "QR" | "MANUAL" | "ROT" = usedModeRef.current ?? "QR";
      const payload: Record<string, unknown> = { mode: m, serve: true };
      if (m === "QR") payload.qrToken = step.token;
      else if (m === "ROT") { payload.roll = step.result.uniqueId; payload.rotatingCode = code; }
      else { payload.roll = step.result.uniqueId; payload.manualCode = code; }
      const res = await fetch(`/api/mess/special-events/${eventId}/token/verify`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) {
        addToast({ message: body?.message ?? "Serve failed", variant: "error" });
        setStep({ kind: "ready", result: step.result, token: step.token, mode: step.mode });
        return;
      }
      const r = body.data.result as VerifyResult;
      addToast({ message: `Served to ${r.name}`, variant: "success" });
      setStep({ kind: "idle" });
      setRoll(""); setCode("");
    } catch (e) {
      addToast({ message: e instanceof Error ? e.message : "Serve failed", variant: "error" });
      if (step.kind === "ready") setStep({ kind: "ready", result: step.result, token: step.token, mode: step.mode });
    }
  };

  const reset = () => { stopCamera(); setStep({ kind: "idle" }); setRoll(""); setCode(""); usedModeRef.current = null; };

  return (
    <WidgetBoundary title="Token verifier">
      <div className="space-y-4">
        <div className="surface-card flex gap-1 bg-bg-surface/60 p-1">
          <button
            type="button"
            onClick={() => { stopCamera(); setMode("QR"); if (step.kind !== "idle") reset(); }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${mode === "QR" ? "bg-action-primary text-white" : "text-text-secondary"}`}
          >
            <Camera className="h-4 w-4" /> Scan QR
          </button>
          <button
            type="button"
            onClick={() => { stopCamera(); setMode("MANUAL"); }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${mode === "MANUAL" ? "bg-action-primary text-white" : "text-text-secondary"}`}
          >
            <KeyRound className="h-4 w-4" /> Manual code
          </button>
          <button
            type="button"
            onClick={() => { stopCamera(); setMode("ROT"); }}
            className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${mode === "ROT" ? "bg-action-primary text-white" : "text-text-secondary"}`}
          >
            <Timer className="h-4 w-4" /> Rotating
          </button>
        </div>

        {/* Opaque QR viewfinder — renders only while scanning. */}
        {step.kind === "scanning" && (
          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-xl border border-border bg-black">
              <video ref={videoRef} className="h-48 w-full object-cover" muted playsInline />
              <canvas ref={canvasRef} className="hidden" />
            </div>
            <button type="button" onClick={reset} className="surface-card w-full px-3 py-2 text-sm">
              Cancel
            </button>
          </div>
        )}

        {step.kind === "idle" && mode === "QR" && (
          <button
            type="button"
            onClick={() => { setStep({ kind: "scanning" }); void openCamera(); }}
            className="surface-card flex w-full flex-col items-center gap-2 py-12 text-sm text-text-secondary hover:bg-bg-elevated"
          >
            <Camera className="size-6" />
            Tap to open the camera and scan the student&#39;s QR token
          </button>
        )}

        {step.kind === "idle" && (mode === "MANUAL" || mode === "ROT") && (
          <form
            onSubmit={(e) => { e.preventDefault(); void verify(mode); }}
            className="grid gap-3 md:grid-cols-2"
          >
            <label className="text-sm text-text-secondary">
              Roll / Unique ID
              <input
                value={roll}
                onChange={(e) => setRoll(e.target.value.toUpperCase())}
                placeholder="24JJ1A0501"
                className="surface-card mt-1 w-full bg-[var(--bg)] px-3 py-2 font-mono text-sm"
              />
            </label>
            <label className="text-sm text-text-secondary">
              {mode === "ROT" ? "6-char rotating code" : "6-character code"}
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="ABC234"
                maxLength={6}
                className="surface-card mt-1 w-full bg-[var(--bg)] px-3 py-2 font-mono text-sm tracking-widest"
              />
            </label>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={!roll || code.length !== 6}
                className="surface-card bg-action-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                Verify
              </button>
            </div>
          </form>
        )}

        {step.kind === "verifying" && (
          <div className="flex items-center gap-2 text-sm text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Verifying…
          </div>
        )}

        {step.kind === "error" && (
          <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
            <XCircle className="mr-1 inline h-4 w-4" /> {step.message}
            <button type="button" onClick={reset} className="ml-2 underline">Try again</button>
          </div>
        )}

        {step.kind === "ready" && (
          <SectionCard
            title="Ready to serve"
            description={`Verified via ${step.mode === "ROT" ? "rotating code" : step.result.method.toLowerCase()}`}
          >
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-1">
                <div className="text-lg font-semibold text-text-primary">{step.result.name}</div>
                <div className="font-mono text-sm text-text-secondary">{step.result.uniqueId}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wide text-text-muted">Selected items</div>
                <ul className="mt-1 space-y-1 text-sm text-text-primary">
                  {step.result.itemLabels.map((l, i) => (
                    <li key={step.result.itemIds[i]} className="flex items-center gap-2">
                      <CheckCircle2 className="size-3.5 text-action-success" /> {l}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button type="button" onClick={reset} className="surface-card px-3 py-2 text-sm">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void serve()}
                className="surface-card inline-flex items-center gap-2 bg-action-success px-3 py-2 text-sm font-medium text-white"
              >
                <ScanLine className="h-4 w-4" /> Serve meal
              </button>
            </div>
          </SectionCard>
        )}
      </div>
    </WidgetBoundary>
  );
}
