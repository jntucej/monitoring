"use client";

/**
 * StudentQrCredentials — the two student credential QRs, side by side:
 *
 *   1. Roll Number QR  — a static QR that encodes ONLY the student's roll
 *      number. This is the human-readable identity credential.
 *   2. Live Token QR   — a signed JWT re-issued every 60 seconds. The gate
 *      scanner verifies it through /api/gate/verify-pass (expiry + jti replay
 *      + account-active checks). It is a separate token type from the mess
 *      token so scanners can route by payload shape.
 *
 * Both endpoints refuse to mint while the account is not ACTIVE.
 */
import { useCallback, useEffect, useState } from "react";
import { QRCode } from "react-qrcode-logo";
import { QrCode, RefreshCw, ShieldCheck, AlertCircle, Loader2 } from "lucide-react";
import { getAuthHeaders, cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";

interface RotatingQr {
  token: string;
  purpose: string;
  expires_in_s: number;
  refresh_in_s: number;
}

function QrFrame({ value }: { value: string }) {
  return (
    <div className="p-3 bg-white rounded-lg shadow-sm">
      <QRCode value={value} size={160} qrStyle="dots" eyeRadius={6} />
    </div>
  );
}

/**
 * These endpoints answer with two shapes: `fail(code, message)` sends
 * `{ message, error: <code> }` while older routes send `{ error: { message } }`.
 * Read whichever is present instead of showing a bare "Unable to…".
 */
function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}

export function StudentQrCredentials() {
  const authUser = useAuthStore((s) => s.user);

  const [roll, setRoll] = useState<string>(
    authUser?.uniqueId ?? authUser?.studentDetails?.roll ?? "",
  );
  const [identityError, setIdentityError] = useState<string | null>(null);

  const [rotating, setRotating] = useState<RotatingQr | null>(null);
  const [rotatingError, setRotatingError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [countdown, setCountdown] = useState(60);

  // Static identity QR (roll + daily signature). Used only to learn the
  // canonical roll from the server; the roll QR itself encodes the bare roll.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/qr/me/identity", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then(async (res) => ({ ok: res.ok, body: await res.json().catch(() => null) }))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (ok && body?.success && body.data) {
          if (body.data.roll) setRoll(body.data.roll);
        } else {
          setIdentityError(apiMessage(body, "Unable to load identity QR."));
        }
      })
      .catch(() => {
        if (!cancelled) setIdentityError("Network error loading identity QR.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchRotating = useCallback(async () => {
    setRefreshing(true);
    setRotatingError(null);
    try {
      const res = await fetch("/api/qr/me/rotating", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success && body.data?.token) {
        setRotating(body.data as RotatingQr);
        setCountdown(body.data.refresh_in_s ?? 60);
      } else {
        setRotatingError(apiMessage(body, "Unable to issue live token."));
        // Retry on the short cadence — an expired live token is unusable.
        setCountdown(5);
      }
    } catch {
      setRotatingError("Network error issuing live token.");
      setCountdown(5);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // First fetch on mount.
  useEffect(() => {
    void fetchRotating();
  }, [fetchRotating]);

  // One long-lived ticker; when it reaches zero we re-issue the token. Using a
  // single interval (instead of recreating one every second) keeps the timer
  // churn off the render path.
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (countdown === 0) void fetchRotating();
  }, [countdown, fetchRotating]);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* ── Roll Number QR (static) ───────────────────────────────── */}
      <section className="surface-card bg-bg-surface p-4 rounded-xl border border-border flex flex-col items-center gap-3">
        <div className="flex w-full items-center gap-2">
          <QrCode className="w-4 h-4 text-action-primary" />
          <h3 className="text-sm font-semibold text-text-primary">Roll Number QR</h3>
        </div>

        {roll ? (
          <>
            <QrFrame value={roll} />
            <p className="font-mono text-sm font-semibold tracking-wide text-text-primary">
              {roll}
            </p>
            <p className="text-[11px] text-text-muted text-center">
              Static identity QR — encodes your roll number only.
            </p>
          </>
        ) : identityError ? (
          <div className="flex flex-col items-center gap-1.5 py-10 text-center">
            <AlertCircle className="w-5 h-5 text-action-danger" />
            <p className="text-xs text-action-danger">{identityError}</p>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
          </div>
        )}
      </section>

      {/* ── Live Token QR (rotates every 60s) ─────────────────────── */}
      <section className="surface-card bg-bg-surface p-4 rounded-xl border border-border flex flex-col items-center gap-3">
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-action-success" />
            <h3 className="text-sm font-semibold text-text-primary">Live Token QR</h3>
          </div>
          <button
            type="button"
            onClick={() => void fetchRotating()}
            disabled={refreshing}
            className="p-1 rounded text-text-muted hover:text-action-primary transition-colors disabled:opacity-50"
            title="Refresh now"
            aria-label="Refresh live token"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", refreshing && "animate-spin")} />
          </button>
        </div>

        {rotating ? (
          <>
            <QrFrame value={rotating.token} />
            <p className="font-mono text-xs font-bold tabular-nums text-action-success">
              Refreshes in {countdown}s
            </p>
            {rotatingError ? (
              // Keep the last valid token on screen — a failed refresh should
              // not blank a QR that may still be inside its 90s TTL.
              <button
                type="button"
                onClick={() => void fetchRotating()}
                className="text-[11px] font-semibold text-action-danger hover:underline"
              >
                Refresh failed — try again
              </button>
            ) : (
              <p className="text-[11px] text-text-muted text-center">
                Signed 60-second token — separate from your mess token.
              </p>
            )}
          </>
        ) : rotatingError ? (
          <div className="flex flex-col items-center gap-1.5 py-10 text-center">
            <AlertCircle className="w-5 h-5 text-action-danger" />
            <p className="text-xs text-action-danger">{rotatingError}</p>
            <button
              type="button"
              onClick={() => void fetchRotating()}
              className="mt-1 text-[11px] font-semibold text-action-primary hover:underline"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="flex h-44 items-center justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
          </div>
        )}
      </section>
    </div>
  );
}

export default StudentQrCredentials;
