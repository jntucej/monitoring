"use client";

/**
 * Mess attendance station — one screen, three colours.
 *
 * The counter operator points the camera at the student's mess token. The
 * result replaces the whole screen:
 *
 *   green — verified + meal recorded
 *   red   — already used / wrong token / expired / malformed
 *   amber — student is not registered for today (needs the mess office)
 *
 * Two token generations are accepted by the same scanner:
 *   • `MESS|...` rotating TOTP  → POST /api/mess/serve { qr, counter_id, session_id }
 *   • legacy `token_code`       → GET /api/mess/token/:code then CAS-serve
 * Keeping both means the counter did not need a second device during the
 * migration from static meal tokens to rotating TOTP tokens.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, KeyRound, X } from "lucide-react";
import { Scanner } from "@/components/operator/Scanner";
import { getAuthHeaders } from "@/lib/utils";
import { toneForOutcome } from "@/lib/mess/scan-result";
import { CounterBar } from "./CounterBar";
import { ResultScreen, type ScanResultData } from "./ResultScreen";

export type ScannerState = "idle" | "scanning" | "green" | "red" | "amber";

export const DISMISS_MS: Record<"green" | "red" | "amber", number> = {
  green: 1800,
  red: 3000,
  amber: 4000,
};

function playFeedback(tone: "green" | "red" | "amber") {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(tone === "green" ? 60 : tone === "amber" ? [80, 50, 80] : [150, 60, 150]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = tone === "green" ? 880 : tone === "amber" ? 520 : 220;
    gain.gain.value = 0.15;
    osc.start();
    osc.stop(ctx.currentTime + (tone === "green" ? 0.12 : 0.25));
  } catch {
    // Audio/haptics are optional
  }
}

/**
 * `/api/mess/serve` answers with two shapes: a flat `VerifyAndRedeemResult`
 * for TOTP scans, and `fail(code, message)` → `{ message, error: <code> }`
 * for parameter/device errors. Read whichever is present.
 */
function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}

/**
 * Legacy `mess_tokens.token_code` rows store the full signed QR tuple:
 * `studentId|messDayId|mealType|mealDate|nonce|hmac`.
 */
function looksLikeLegacyToken(payload: string): boolean {
  const parts = payload.split("|");
  return (
    parts.length === 6 &&
    /^[0-9a-f-]{36}$/i.test(parts[0]) &&
    /^[0-9a-f-]{36}$/i.test(parts[1])
  );
}

export function MessScanner({
  counterId,
  counterName,
  sessionId,
  mealType,
  initialServed = 0,
  capacity = null,
}: {
  counterId: string;
  counterName: string;
  sessionId: string;
  mealType: string;
  initialServed?: number;
  capacity?: number | null;
}) {
  const [state, setState] = useState<ScannerState>("idle");
  const [result, setResult] = useState<ScanResultData | null>(null);
  const [served, setServed] = useState(initialServed);
  const [scannerOpen, setScannerOpen] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideStudentId, setOverrideStudentId] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const showResult = useCallback((tone: "green" | "red" | "amber", data: ScanResultData) => {
    setResult(data);
    setState(tone);
    playFeedback(tone);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      busyRef.current = false;
      setState("idle");
      setResult(null);
    }, DISMISS_MS[tone]);
  }, []);

  /** Rotating TOTP token (`MESS|...`) — verify + redeem in one call. */
  const verifyTotp = useCallback(
    async (payload: string) => {
      if (!sessionId) {
        showResult("red", {
          outcome: "wrong_session",
          reason: "No active meal session — ask the mess office to open the session.",
        });
        return;
      }
      try {
        const res = await fetch("/api/mess/serve", {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({
            qr: payload,
            counter_id: counterId,
            session_id: sessionId,
          }),
        });
        const body = await res.json().catch(() => null);
        const d = (body?.data ?? body) as ScanResultData & { outcome?: string } | null;
        const outcome = typeof d?.outcome === "string" ? d.outcome : res.ok ? "ok" : "invalid_code";
        if (outcome === "ok") setServed((s) => s + 1);
        showResult(toneForOutcome(outcome), {
          outcome,
          reason: d?.reason ?? (d ? undefined : apiMessage(body, "Invalid mess token.")),
          student_name: d?.student_name,
          roll_no: d?.roll_no,
          meal_type: d?.meal_type,
          special_subline: d?.special_subline ?? null,
        });
      } catch {
        showResult("red", { outcome: "network_error", reason: "Network error — could not reach the verifier." });
      }
    },
    [counterId, sessionId, showResult],
  );

  /** Legacy static token codes (issued by the mess-finalize cron). */
  const verifyLegacy = useCallback(
    async (code: string) => {
      try {
        const res = await fetch(`/api/mess/token/${encodeURIComponent(code)}`, {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        const body = await res.json().catch(() => null);
        const d = body?.data ?? body;
        if (!res.ok || !d || d.valid !== true) {
          const reason = String(d?.reason ?? "");
          const outcome =
            reason === "NOT_FOUND"
              ? "not_registered"
              : reason === "USED"
                ? "duplicate"
                : "invalid_code";
          const message =
            reason === "NOT_FOUND"
              ? "Not registered for today's meal."
              : reason === "USED"
                ? "This token was already used."
                : reason === "EXPIRED"
                  ? "This token has expired."
                  : reason === "REVOKED"
                    ? "This token was revoked."
                    : apiMessage(body, "Token is not valid.");
          showResult(toneForOutcome(outcome), {
            outcome,
            reason: message,
            student_name: d?.studentName,
            roll_no: d?.studentRoll,
          });
          return;
        }

        const serveRes = await fetch("/api/mess/serve", {
          method: "POST",
          headers: getAuthHeaders(),
          body: JSON.stringify({ tokenCode: code }),
        });
        const serveBody = await serveRes.json().catch(() => null);
        if (serveRes.ok) {
          setServed((s) => s + 1);
          showResult("green", {
            outcome: "ok",
            student_name: d?.studentName,
            roll_no: d?.studentRoll,
            meal_type: d?.primaryItem ?? undefined,
          });
        } else {
          showResult("red", {
            outcome: "invalid_code",
            reason: apiMessage(serveBody, "Could not record this meal."),
            student_name: d?.studentName,
            roll_no: d?.studentRoll,
          });
        }
      } catch {
        showResult("red", { outcome: "network_error", reason: "Network error — could not reach the verifier." });
      }
    },
    [showResult],
  );

  const processPayload = useCallback(
    (raw: string) => {
      if (busyRef.current) return;
      const payload = (raw || "").trim();
      if (!payload) return;
      busyRef.current = true;
      setState("scanning");
      setResult(null);
      if (payload.startsWith("MESS|")) {
        void verifyTotp(payload);
      } else if (looksLikeLegacyToken(payload)) {
        void verifyLegacy(payload);
      } else {
        // Roll/identity QR or an unrelated barcode — "wrong token" is red.
        showResult("red", {
          outcome: "invalid_code",
          reason: "Wrong token type — scan the student's mess token, not an ID/roll QR.",
        });
      }
    },
    [verifyLegacy, verifyTotp],
  );

  async function submitOverride(e: React.FormEvent) {
    e.preventDefault();
    setOverrideError(null);
    if (!overrideStudentId.trim() || !overrideReason.trim()) return;
    try {
      const res = await fetch("/api/mess/serve", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          manual_override: true,
          student_id: overrideStudentId.trim(),
          reason_text: overrideReason.trim(),
          counter_id: counterId,
          session_id: sessionId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setOverrideError(apiMessage(body, "Could not record the override."));
        return;
      }
      setServed((s) => s + 1);
      setOverrideOpen(false);
      setOverrideStudentId("");
      setOverrideReason("");
      showResult("green", { outcome: "manual_override", student_name: "Manual override" });
    } catch {
      setOverrideError("Network error — could not record the override.");
    }
  }

  return (
    <div className="flex min-h-[80vh] flex-col overflow-hidden bg-black text-white">
      <CounterBar
        mealType={mealType}
        counterName={counterName}
        served={served}
        capacity={capacity}
      />

      <div className="relative min-h-0 flex-1">
        <Scanner
          isOpen={scannerOpen}
          active={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={processPayload}
          // Keep the camera live for back-to-back students; the busyRef guard
          // drops re-reads while a verdict overlay is on screen.
          onScanComplete={() => {}}
          onManualEntryClick={() => {
            setScannerOpen(false);
            setManualOpen(true);
          }}
          gateId={`mess-counter-${counterId}`}
          initialMode="qr"
        />

        {!scannerOpen && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-neutral-950 p-4">
            <div className="w-full max-w-sm space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5 text-center">
              <p className="text-sm font-bold text-white">Scanner paused</p>
              <p className="text-xs text-neutral-400">Re-open the camera or enter a token code.</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setManualOpen(false);
                    setScannerOpen(true);
                  }}
                  className="min-h-[48px] rounded-lg bg-emerald-600 text-sm font-bold text-white active:scale-[0.99]"
                >
                  Open camera
                </button>
                <button
                  type="button"
                  onClick={() => setManualOpen(true)}
                  className="min-h-[48px] rounded-lg border border-neutral-700 bg-neutral-800 text-sm font-bold text-neutral-100 active:scale-[0.99]"
                >
                  Enter code
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* A single-screen verdict replaces the whole viewport. */}
      {state !== "idle" && state !== "scanning" && (
        <div className="fixed inset-0 z-[100]">
          <ResultScreen tone={state} data={result} />
        </div>
      )}

      {state === "scanning" && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/80 text-white">
          <Loader2 className="h-8 w-8 animate-spin" />
          <p className="text-sm font-semibold">Verifying mess token…</p>
        </div>
      )}

      {/* Manual fallback: paste a rotating payload or type a legacy code. */}
      {manualOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = manualCode.trim();
              if (!code) return;
              setManualOpen(false);
              setManualCode("");
              processPayload(code);
            }}
            className="w-full max-w-sm space-y-3 rounded-xl border border-neutral-700 bg-neutral-900 p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white">Enter token</p>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded p-1 text-neutral-400 hover:text-white"
                aria-label="Close manual entry"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              autoFocus
              placeholder="MESS|… or paste the token payload"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 font-mono text-xs text-white placeholder:text-neutral-500"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="flex-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white disabled:opacity-40"
              >
                Verify
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualOpen(false);
                  setScannerOpen(true);
                }}
                className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2.5 text-sm font-semibold text-neutral-200"
              >
                Camera
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setManualOpen(false);
                setOverrideOpen(true);
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-700 px-3 py-2 text-xs font-semibold text-neutral-300"
            >
              <KeyRound className="h-3.5 w-3.5" /> Manual override (no token)
            </button>
          </form>
        </div>
      )}

      {overrideOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={submitOverride}
            className="w-full max-w-sm space-y-2 rounded-xl border border-neutral-700 bg-neutral-900 p-4"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white">Manual override</p>
              <button
                type="button"
                onClick={() => setOverrideOpen(false)}
                className="rounded p-1 text-neutral-400 hover:text-white"
                aria-label="Close override"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-[11px] text-neutral-400">
              Use only after the mess office confirms eligibility. The override is
              audited and alerts the mess in-charge.
            </p>
            <input
              value={overrideStudentId}
              onChange={(e) => setOverrideStudentId(e.target.value)}
              placeholder="Student UUID"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500"
              required
            />
            <input
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Reason (required)"
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-white placeholder:text-neutral-500"
              required
            />
            {overrideError && <p className="text-xs text-rose-400">{overrideError}</p>}
            <button
              type="submit"
              className="w-full rounded-lg bg-amber-500 px-3 py-2.5 text-sm font-bold text-black"
            >
              Record override
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
