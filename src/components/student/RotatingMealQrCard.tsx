"use client";

import { useEffect, useState } from "react";
import { QrCode, RefreshCw, CheckCircle2, AlertCircle } from "lucide-react";
import { QRCode } from "react-qrcode-logo";
import { getAuthHeaders } from "@/lib/utils";

function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}

interface QrData {
  qr: string;
  counter: number;
  expires_in_s: number;
  already_scanned: boolean;
  session: {
    id: string;
    meal_date: string;
    meal_type: string;
    window_opens_at: string;
    window_closes_at: string;
  };
}

export function RotatingMealQrCard() {
  const [data, setData] = useState<QrData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(30);

  const fetchQr = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mess/my-qr", {
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success && body.data) {
        setData(body.data);
        setCountdown(body.data.expires_in_s || 30);
      } else {
        setError(apiMessage(body, "No active meal serving window right now."));
      }
    } catch {
      setError("Unable to load meal token QR.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQr();
  }, []);

  useEffect(() => {
    if (countdown <= 0) {
      fetchQr();
      return;
    }
    const timer = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  return (
    <div className="surface-card bg-bg-surface p-4 rounded-xl border border-border space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-action-primary" />
          <h3 className="text-sm font-semibold text-text-primary">
            Rotating Meal Token QR
          </h3>
        </div>
        <button
          type="button"
          onClick={fetchQr}
          disabled={loading}
          className="text-text-muted hover:text-action-primary transition-colors p-1 rounded"
          title="Refresh QR"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error ? (
        <div className="p-4 rounded-lg bg-bg-elevated border border-border text-center space-y-1">
          <AlertCircle className="w-5 h-5 text-text-muted mx-auto" />
          <p className="text-xs font-medium text-text-secondary">{error}</p>
          <p className="text-[11px] text-text-muted">
            Tokens activate automatically when dining hall doors open.
          </p>
        </div>
      ) : data ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-text-secondary uppercase">
              {data.session.meal_type} · {data.session.meal_date}
            </span>
            <span className="text-xs font-mono tabular-nums font-bold text-action-primary">
              Refreshes in {countdown}s
            </span>
          </div>

          <div className="p-3 bg-white rounded-lg flex flex-col items-center justify-center border border-border/50">
            <QRCode value={data.qr} size={200} qrStyle="dots" eyeRadius={6} />
          </div>

          <details className="text-[11px] text-text-muted">
            <summary className="cursor-pointer select-none">Show code for manual entry</summary>
            <p className="mt-1 break-all font-mono text-[10px] leading-tight text-text-secondary">
              {data.qr}
            </p>
          </details>

          <div className="flex items-center justify-between text-xs text-text-muted">
            <span>Counter #{data.counter}</span>
            {data.already_scanned ? (
              <span className="text-action-success flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" /> Scanned
              </span>
            ) : (
              <span className="text-action-warning font-medium">Ready to scan</span>
            )}
          </div>
        </div>
      ) : (
        <div className="h-32 flex items-center justify-center text-xs text-text-muted">
          Loading rotating token…
        </div>
      )}
    </div>
  );
}

export default RotatingMealQrCard;
