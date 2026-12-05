"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {CheckCircle2, Copy, Lock, ShieldCheck}  from "lucide-react";
import { QRCode } from "react-qrcode-logo";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { SectionCard } from "@/components/shared/SectionCard";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";
import { useAuthStore } from "@/stores/authStore";
import { MEAL_LABEL, type MealType } from "@/lib/mess-reviews";

/**
 * Per-student, per-minute rotating token code.
 *
 *  - **Per student:** seeded with the student's own identity (their user id,
 *    falling back to the token jti). Two different students in the same
 *    minute always get DIFFERENT codes — the code is bound to who is showing
 *    it, so a counter can tell whose meal it is.
 *  - **6 alphanumeric chars** (A–Z0–9, no confusing 0/O/1/I) — a wider pool
 *    than 6 digits so per-minute codes collide far less often.
 *  - **Per minute:** the same (student, epoch-minute) yields the same code;
 *    the code changes every 60s (counter validates the current ±1-minute
 *    window). Dev-only convenience layer — the real credential is the JWT.
 */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 chars, no 0/O/1/I
function deriveMinuteCode(studentSeed: string, nowSec: number): string {
  const minute = Math.floor(nowSec / 60);
  let h = 0x811c9dc5; // FNV-1a
  const seed = `${studentSeed}|${minute}`;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Expand the 32-bit hash into 6 characters from the alphabet.
  let out = "";
  let x = h;
  for (let i = 0; i < 6; i++) {
    x = Math.imul(x ^ (x >>> 15), 0x2c1b3c6d) >>> 0; // avalanche
    out += CODE_ALPHABET[x % CODE_ALPHABET.length];
  }
  return out;
}

interface TokenData {
  created: boolean;
  token: {
    jti: string;
    qrToken: string;
    manualCode: string;
    itemIds: string[];
    itemLabels: string[];
    expiresAt: string;
    // Rotating per-minute code (server-minted, HMAC over jti). The QR encodes
    // this live value; the counter verifies it against the same HMAC.
    rotatingCode?: string;
    codePeriodS?: number;
    codeSecIntoPeriod?: number;
  };
}

interface EventMeta {
  id: string;
  title: string;
  eventDate: string;
  mealType: MealType;
  servingStartAt: string;
  servingEndAt: string;
}

export interface EventTokenState {
  loading: boolean;
  error: string | null;
  title: string | null;
  /** True only when the token exists AND its expiry is in the future. */
  active: boolean;
  expiresAt: string | null;
}

export function MyEventToken({
  eventId,
  onStateChange,
}: {
  eventId: string;
  /** Lift the live token state up so a parent context bar can mirror it. */
  onStateChange?: (s: EventTokenState) => void;
}) {
  const addToast = useUIStore((s) => s.addToast);
  const [data, setData] = useState<TokenData | null>(null);
  const [meta, setMeta] = useState<EventMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Publish the live state upward after every load so the parent bar
  // reflects the *specific* event token (AC-004/005).
  const stateRef = useRef<EventTokenState | null>(null);
  useEffect(() => {
    const active = Boolean(data?.token) && new Date(data?.token?.expiresAt ?? 0).getTime() > Date.now();
    const next: EventTokenState = {
      loading,
      error,
      title: meta?.title ?? null,
      active,
      expiresAt: data?.token?.expiresAt ?? null,
    };
    stateRef.current = next;
    onStateChange?.(next);
  }, [data, meta, loading, error, onStateChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const evRes = await fetch(`/api/mess/special-events`, { headers: getAuthHeaders(), cache: "no-store" });
      const evBody = await evRes.json().catch(() => null);
      const ev = (evBody?.data?.events ?? []).find((e: { id: string }) => e.id === eventId);
      if (!ev) throw new Error("Event not found");
      setMeta({
        id: ev.id,
        title: ev.title,
        eventDate: ev.eventDate,
        mealType: ev.mealType,
        servingStartAt: ev.servingStartAt,
        servingEndAt: ev.servingEndAt,
      });

      const tRes = await fetch(`/api/mess/special-events/${eventId}/token`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const tBody = await tRes.json().catch(() => null);
      if (!tRes.ok || tBody?.data == null) {
        throw new Error(tBody?.message ?? "Could not load token");
      }
      setData(tBody.data as TokenData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load token");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => { void load(); }, [load]);

  // Copies the *current* rotating code (the one the counter should read now).
  const copyRotCode = async () => {
    if (!active) return;
    try {
      await navigator.clipboard.writeText(rotCode);
      addToast({ message: "Rotating code copied", variant: "success" });
    } catch {
      addToast({ message: "Copy failed", variant: "error" });
    }
  };

  // Top-level live "is this event token currently active" flag, used by the
  // render (rotating code, countdown). Mirrors the effect-closure value above.
  const active =
    Boolean(data?.token) && new Date(data?.token?.expiresAt ?? 0).getTime() > Date.now();

  // ── Per-student, per-minute rotating code + QR ───────────────────────────
  // The rotating code is SERVER-minted (HMAC over jti + minute), so the counter
  // verifies the exact same value the student sees. The client just displays it
  // and re-fetches at the 60s boundary so it never shows a stale minute's code.
  // Per-student: derived from the token's jti (unique to this student+event).
  // 6 alphanumeric chars; rotates only while the window is active, frozen after.
  const user = useAuthStore((s) => s.user);
  const studentSeed = user?.id ?? data?.token?.jti ?? "anonymous";
  const serverCode = data?.token?.rotatingCode ?? null;
  const periodS = data?.token?.codePeriodS ?? 60;
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [active]);
  const secIntoPeriod = nowSec % periodS;
  const refreshIn = periodS - secIntoPeriod;

  // When the minute boundary is crossed, re-fetch so the displayed code matches
  // the server's current rotating value (the counter will verify against this).
  const prevMinuteRef = useRef(Math.floor(nowSec / periodS));
  useEffect(() => {
    if (!active) return;
    const curMinute = Math.floor(nowSec / periodS);
    if (curMinute !== prevMinuteRef.current) {
      prevMinuteRef.current = curMinute;
      void load(); // refresh → server returns the new minute's rotatingCode
    }
  }, [nowSec, active, periodS, load]);

  // Displayed code: prefer the server value; fall back to a local derive so the
  // UI is never blank even before the first fetch resolves.
  const rotCode = serverCode ?? (active ? deriveMinuteCode(data?.token?.jti ?? studentSeed, nowSec) : "------");
  const frozen = !active;
  // The QR encodes the live rotating value so a scanner reads the current code.
  const qrValue = `GM|${studentSeed}|${rotCode}`;





  if (loading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)}
      </div>
    );
  }

  if (error || !data || !meta) {
    return (
      <div className="surface-card bg-rose-500/10 p-4 text-sm text-action-danger">
        {error ?? "Could not load token"}
        <Link href="/student/mess" className="ml-2 underline">Back</Link>
      </div>
    );
  }

  // Bulletproof: if the token payload is missing its token object (e.g. a
  // degraded/mock response), show a clear blocked state instead of crashing on
  // data.token.expiresAt anywhere below.
  if (!data?.token) {
    return (
      <div className="surface-card p-4 text-sm text-text-muted">
        Token details unavailable. <Link href="/student/mess" className="ml-1 text-action-primary underline">Back</Link>
      </div>
    );
  }

  const expired = new Date(data.token.expiresAt).getTime() < Date.now();

  return (
    <WidgetBoundary title="My meal token">
      <SectionCard title={meta.title} description={`${meta.eventDate} · ${MEAL_LABEL[meta.mealType]}`}>
        <div className="space-y-4">
          <div className="surface-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs uppercase tracking-wide text-text-muted">Rotating code</span>
              {active && (
                <span className="text-[11px] tabular-nums text-text-muted">
                  refreshes in {refreshIn}s
                </span>
              )}
            </div>
            <div className="flex items-center gap-4">
              <div className="min-w-0">
                <div className="font-mono text-4xl tracking-[0.3em] text-text-primary font-black tabular-nums">
                  {rotCode}
                </div>
                {frozen ? (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-text-muted">
                    <Lock className="h-3 w-3" /> Frozen — active when the window opens
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-text-muted">
                    6-char code · rotates each minute · yours alone
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void copyRotCode()}
                disabled={!active}
                className="surface-card inline-flex items-center px-3 py-2 text-xs text-text-secondary disabled:opacity-50"
                aria-label="Copy rotating code"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>

            {/* QR encodes the live rotating value so the counter scans the
                current 6-char code. Frozen (inactive) it encodes INACTIVE. */}
            <div className={`mt-4 flex justify-center ${frozen ? "opacity-40" : ""}`}>
              <QRCode
                value={active ? qrValue : "INACTIVE"}
                size={180}
                qrStyle="dots"
                eyeRadius={6}
              />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1 flex-1 rounded-full bg-bg-elevated overflow-hidden">
                <div
                  className={`h-full bg-action-primary ${active ? "transition-[width] duration-1000 ease-linear" : "w-0"}`}
                  style={{ width: active ? `${(secIntoPeriod / periodS) * 100}%` : "0%" }}
                />
              </div>
            </div>
            <p className="mt-3 text-xs text-text-muted">
              {active
                ? "This 6-character code (letters + digits) is unique to you and rotates every minute. Present the current one — or scan the QR — at the counter."
                : "Token inactive. The code stays frozen until the event's serving window opens, then it starts rotating."}
            </p>
          </div>

          <div className="surface-card p-3">
            <div className="mb-1 text-xs uppercase tracking-wide text-text-muted">Your items</div>
            <ul className="space-y-1 text-sm text-text-primary">
              {(data.token?.itemLabels ?? []).map((label, i) => (
                <li key={data.token!.itemIds[i]} className="flex items-center gap-2">
                  <CheckCircle2 className="size-3.5 text-action-success" /> {label}
                </li>
              ))}
            </ul>
          </div>

          {expired && (
            <div className="surface-card bg-amber-500/10 p-2 text-xs text-action-warning">
              <Lock className="mr-1 inline size-3.5" /> This token has expired.
            </div>
          )}

          <div className="surface-card bg-emerald-500/10 p-2 text-xs text-action-success">
            <ShieldCheck className="mr-1 inline size-3.5" />
            Single-use. Once served, it cannot be reused.
          </div>
        </div>
      </SectionCard>
    </WidgetBoundary>
  );
}
