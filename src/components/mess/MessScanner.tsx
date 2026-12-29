"use client";

/**
 * Mess attendance station — one screen, three colours.
 *
 * The counter operator points the camera at the student's mess token. The
 * result replaces the whole screen:
 *
 *   green — verified + meal recorded   (stays up with a big "Scan Next" button)
 *   red   — already used / wrong token / expired / malformed
 *   amber — student is not registered for today (needs the mess office)
 *
 * Two token generations are accepted by the same scanner:
 *   • `MESS|...` rotating TOTP  → POST /api/mess/serve { qr, counter_id, session_id }
 *   • legacy `token_code`       → GET /api/mess/token/:code then CAS-serve
 *
 * Fallbacks:
 *   • Manual roll entry: operator types the student's roll number; the
 *     scanner fetches the student profile (photo, name, roll, meal type)
 *     and records attendance on confirm. Clicking the profile photo opens
 *     it enlarged.
 *   • Scan history panel shows recent scan events.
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
    // ignore audio feedback failures
  }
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
  const [manualRoll, setManualRoll] = useState("");
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [overrideStudentId, setOverrideStudentId] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ student_name?: string; roll_no?: string; outcome?: string; timestamp: string }>>([]);
  const [rollEntryOpen, setRollEntryOpen] = useState(false);
  const [rollEntryStudent, setRollEntryStudent] = useState<{
    name: string;
    roll: string;
    photo_url: string | null;
    meal_type: string | null;
  } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    // Load recent scan history for this session/counter on mount.
    const loadHistory = async () => {
      try {
        const res = await fetch(
          `/api/mess/scan-history?session_id=${encodeURIComponent(sessionId)}&counter_id=${encodeURIComponent(counterId)}`,
          { headers: getAuthHeaders() }
        );
        if (res.ok) {
          const body = await res.json();
          const rows = body?.data?.rows ?? body?.rows ?? [];
          setHistory(
            rows.map((r: any) => ({
              student_name: r.student_name ?? null,
              roll_no: r.roll_no ?? null,
              outcome: r.outcome ?? null,
              timestamp: r.timestamp ?? r.scanned_at ?? "",
            }))
          );
        }
      } catch {
        setHistory([]);
      }
    };
    void loadHistory();
  }, [sessionId, counterId]);

  const addHistory = useCallback(
    (entry: { student_name?: string; roll_no?: string; outcome?: string; timestamp: string }) => {
      setHistory((prev) => [entry, ...prev].slice(0, 50));
    },
    []
  );

  const showResult = useCallback((tone: "green" | "red" | "amber", data: ScanResultData) => {
    setResult(data);
    setState(tone);
    playFeedback(tone);
    if (tone === "green") {
      // Green stays on-screen with a prominent "Scan Next" button — no auto-dismiss.
      // The operator taps "Scan Next" to continue scanning.
      if (timerRef.current) clearTimeout(timerRef.current);
      return;
    }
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
    [counterId, sessionId, showResult]
  );

  /** Legacy static token codes (issued by the mess-finalize cron). */
  const verifyLegacy = useCallback(
    async (code: string) => {
      try {
        const res = await fetch(`/api/mess/token/${encodeURIComponent(code)}`, {
          headers: getAuthHeaders(),
        });
        if (!res.ok) {
          showResult("red", { outcome: "invalid_code", reason: "Invalid or already-used token." });
          return;
        }
        const body = await res.json();
        const d = body?.data ?? body;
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
    [showResult]
  );

  function looksLikeLegacyToken(payload: string): boolean {
    const parts = payload.split("|");
    return (
      parts.length === 6 &&
      /^[0-9a-f-]{36}$/i.test(parts[0]) &&
      /^[0-9a-f-]{36}$/i.test(parts[1])
    );
  }

  const processPayload = useCallback(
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
    [counterId, sessionId, showResult]
  );

  const submitOverride = useCallback(
    async (e: React.FormEvent) => {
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
      } catch {
        setOverrideError("Network error — could not record the override.");
      }
    },
    [counterId, sessionId, showResult]
  );

  /** Fetch student profile by roll number (unique_id) for manual entry. */
  const fetchStudentByRoll = useCallback(
    async (roll: string) => {
      const res = await fetch(`/api/mess/by-roll?roll=${encodeURIComponent(roll)}`, { headers: getAuthHeaders() });
      if (!res.ok) return null;
      const body = await res.json();
      const d = body?.data ?? body;
      if (!d) return null;
      return {
        name: d.name ?? d.student_name ?? null,
        roll: d.roll ?? d.unique_id ?? roll,
        photo_url: d.photo_url ?? null,
        meal_type: d.meal_type ?? null,
      };
    },
    []
  );

  const confirmManualRoll = useCallback(async () => {
    if (!rollEntryStudent) return;
    try {
      const res = await fetch("/api/mess/serve", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          manual_override: true,
          student_id: rollEntryStudent.roll,
          reason_text: "manual roll entry",
          counter_id: counterId,
          session_id: sessionId,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setOverrideError(apiMessage(body, "Could not record attendance."));
        return;
      }
      setServed((s) => s + 1);
      addHistory({
        student_name: rollEntryStudent.name,
        roll_no: rollEntryStudent.roll,
        outcome: "manual_override",
        timestamp: new Date().toISOString(),
      });
      setRollEntryOpen(false);
      setRollEntryStudent(null);
    } catch {
      setOverrideError("Network error — could not record attendance.");
    }
  }, [rollEntryStudent, counterId, sessionId, addHistory]);

  return (
    <div className="flex min-h-[80vh] flex-col overflow-hidden bg-black text-white">
      <CounterBar
        mealType={mealType}
        counterName={counterName}
        served={served}
        capacity={capacity}
      />

      {/* Scan History Panel */}
      {history.length > 0 && (
        <details className="mt-3">
          <summary className="flex items-center justify-between text-sm text-text-muted cursor-pointer">
            <span>Scan History</span>
            <span className="text-xs text-neutral-400">▲</span>
          </summary>
          <div className="mt-2 max-h-40 overflow-y-auto space-y-1 text-xs text-neutral-500">
            {history.map((h) => (
              <div key={h.timestamp} className="flex items-center gap-2">
                <span>{h.student_name ?? "Unknown"}</span>
                <span>{h.roll_no ?? ""}</span>
                <span>{h.outcome ?? "—"}</span>
                <span>{new Date(h.timestamp).toLocaleTimeString()}</span>
              </div>
            ))}
            {history.length === 0 && <span className="text-neutral-500">No scans yet</span>}
          </div>
        </details>
      )}

      {/* Manual Roll Entry Mode */}
      {rollEntryOpen && (
        <div className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-6">
          <div className="w-full max-w-md rounded-2xl border border-neutral-700 bg-neutral-900 p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">Manual Roll Entry</h3>
            <p className="text-text-muted">
              Enter student roll number to verify and record attendance
            </p>
            <input
              onChange={(e) => {
                setManualRoll(e.target.value.trim());
                setRollEntryStudent(null);
              }}
              value={manualRoll}
              placeholder="Student roll number"
              className="w-full rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2.5 text-white focus:outline-none focus:border-emerald-500"
              autoComplete="off"
            />
            <button
              type="button"
              onClick={async () => {
                if (!manualRoll) return;
                const profile = await fetchStudentByRoll(manualRoll);
                setRollEntryStudent(profile);
              }}
              className="w-full rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-black"
            >
              Look up student
            </button>
            {rollEntryStudent && (
              <div className="mt-4 p-3 bg-neutral-800 rounded">
                <div className="flex items-center gap-3">
                  {rollEntryStudent.photo_url ? (
                    <img
                      src={rollEntryStudent.photo_url}
                      alt={rollEntryStudent.name}
                      className="h-16 w-16 cursor-pointer rounded-full object-cover transition hover:scale-110"
                      onClick={() => setRollEntryStudent(prev => (prev && prev.photo_url ? null : rollEntryStudent))}
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-700">
                      <span className="text-[10px] text-neutral-400">👤</span>
                    </div>
                  )}
                  <div>
                    <p className="font-medium text-white">{rollEntryStudent.name}</p>
                    <p className="text-xs text-neutral-400">
                      {rollEntryStudent.roll} — {rollEntryStudent.meal_type ?? "—"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => confirmManualRoll()}
                  className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-black"
                >
                  Confirm Attendance
                </button>
                <button
                  type="button"
                  onClick={() => setRollEntryOpen(false)}
                  className="mt-2 w-full rounded-lg bg-gray-600 px-3 py-2.5 text-sm font-bold text-white"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <Scanner
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={(roll) => {
            const raw = roll.trim();
            if (!raw) return;
            busyRef.current = true;
            setState("scanning");
            setResult(null);
            void processPayload(raw);
          }}
        />
      </div>

      {/* A single-screen verdict replaces the whole viewport. */}
      {state !== "idle" && state !== "scanning" && (
        <div className="fixed inset-0 z-[100]">
          <ResultScreen tone={state} data={result} />
          {state === "green" && (
            <button
              type="button"
              className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[101] w-64 rounded-full bg-emerald-700 px-4 py-3 text-sm font-bold text-black hover:bg-emerald-600"
              onClick={() => {
                busyRef.current = false;
                setState("idle");
                setResult(null);
                setScannerOpen(true);
              }}
            >
              Scan Next →
            </button>
          )}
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
              className="w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2.5 font-mono text-sm"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-black"
              >
                Verify
              </button>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="flex-1 rounded-lg bg-neutral-700 px-3 py-2.5 text-sm font-bold text-white"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual override form */}
      {overrideOpen && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={submitOverride} className="w-full max-w-sm space-y-3 rounded-xl border border-neutral-700 bg-neutral-900 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-white">Manual Override</p>
              <button
                type="button"
                onClick={() => setOverrideOpen(false)}
                className="rounded p-1 text-neutral-400 hover:text-white"
                aria-label="Close override"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-xs font-medium text-neutral-400">Student ID</label>
              <input
                value={overrideStudentId}
                onChange={(e) => setOverrideStudentId(e.target.value.trim())}
                className="w-full rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2.5 text-white"
              />
              <label className="text-xs font-medium text-neutral-400">Reason</label>
              <input
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value.trim())}
                className="w-full rounded-lg border border-neutral-600 bg-neutral-800 px-3 py-2.5 text-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-bold text-black"
              >
                Record
              </button>
              <button
                type="button"
                onClick={() => setOverrideOpen(false)}
                className="flex-1 rounded-lg bg-neutral-700 px-3 py-2.5 text-sm font-bold text-white"
              >
                Cancel
              </button>
            </div>
            {overrideError && <p className="text-xs text-rose-400">{overrideError}</p>}
          </form>
        </div>
      )}
    </div>
  );
}

function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}
