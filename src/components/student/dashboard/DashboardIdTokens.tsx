"use client";

/**
 * Compact dashboard widget: the student's roll number, a live QR, and two
 * on-demand token buttons (Live / Mess). Surfaces the same credentials the
 * full /student/id page uses but in dashboard form, so the roll + QR are
 * always visible without a page hop.
 *
 *   Live token  → /api/students/qr-token  (signed, short-lived identity QR)
 *   Mess token  → /api/mess/my-qr        (rotating meal QR)
 *
 * Pressing a button reveals that token's QR AND copies the code to the
 * clipboard (the code is what a warden/dining staff types when the scan fails).
 */
import { useCallback, useEffect, useState } from "react";
import {
  Copy,
  Check,
  RefreshCw,
  ShieldCheck,
  UtensilsCrossed,
} from "lucide-react";
import { QRCode as QrImage } from "react-qrcode-logo";
import { getAuthHeaders, cn } from "@/lib/utils";

type Which = "live" | "mess";

interface Props {
  roll?: string | null;
}

export function DashboardIdTokens({ roll }: Props) {
  const [liveQr, setLiveQr] = useState<string | null>(null);
  const [messQr, setMessQr] = useState<string | null>(null);
  const [active, setActive] = useState<Which>("live");
  const [copied, setCopied] = useState<Which | null>(null);

  const loadLive = useCallback(async () => {
    try {
      const r = await fetch("/api/students/qr-token", {
        cache: "no-store",
        headers: getAuthHeaders(),
      });
      const j = await r.json().catch(() => null);
      if (j?.data?.qrToken) setLiveQr(j.data.qrToken);
    } catch {
      /* no live token yet — button stays disabled until re-issue */
    }
  }, []);

  const loadMess = useCallback(async () => {
    try {
      const r = await fetch("/api/mess/my-qr", {
        cache: "no-store",
        headers: getAuthHeaders(),
      });
      const j = await r.json().catch(() => null);
      if (j?.success && j.data?.qr) setMessQr(j.data.qr);
    } catch {
      /* no active mess window — button stays disabled */
    }
  }, []);

  useEffect(() => {
    void loadLive();
    void loadMess();
  }, [loadLive, loadMess]);

  const shown = active === "live" ? liveQr : messQr;

  const press = useCallback(
    async (which: Which) => {
      setActive(which);
      const code = which === "live" ? liveQr : messQr;
      if (code) {
        try {
          await navigator.clipboard.writeText(code);
          setCopied(which);
          setTimeout(() => setCopied(null), 1600);
        } catch {
          /* clipboard unavailable (non-secure ctx) — user can still screenshot */
        }
      }
    },
    [liveQr, messQr],
  );

  return (
    <div className="rounded-xl border border-border bg-bg-elevated p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-action-primary" />
          <p className="text-xs font-semibold text-text-primary">
            ID &amp; Tokens
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (active === "live") void loadLive();
            else void loadMess();
          }}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-text-muted hover:bg-bg-surface"
          title="Re-issue token"
        >
          <RefreshCw className="h-3 w-3" />
          Re-issue
        </button>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-text-muted">Roll Number</p>
          <p className="font-mono text-lg font-bold text-text-primary break-all">
            {roll ?? "—"}
          </p>
          <div className="mt-2 flex gap-1.5">
            <button
              type="button"
              disabled={!liveQr}
              onClick={() => press("live")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                active === "live"
                  ? "bg-action-primary text-white"
                  : "bg-bg-surface text-text-secondary border border-border hover:bg-bg-base",
                !liveQr && "opacity-50",
              )}
            >
              {copied === "live" ? (
                <Check className="h-3 w-3" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              Live
            </button>
            <button
              type="button"
              disabled={!messQr}
              onClick={() => press("mess")}
              className={cn(
                "inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                active === "mess"
                  ? "bg-action-primary text-white"
                  : "bg-bg-surface text-text-secondary border border-border hover:bg-bg-base",
                !messQr && "opacity-50",
              )}
            >
              {copied === "mess" ? (
                <Check className="h-3 w-3" />
              ) : (
                <UtensilsCrossed className="h-3 w-3" />
              )}
              Mess
            </button>
          </div>
          {copied && (
            <p className="mt-1.5 text-[10px] text-action-success">
              {active} token copied — hand it over if the scan fails.
            </p>
          )}
          {!shown && (
            <p className="mt-1.5 text-[10px] text-text-muted">
              {active === "mess"
                ? "No active mess window right now."
                : "Re-issue to load your live token."}
            </p>
          )}
        </div>

        {/* The active token's QR. Falls back to a roll-only QR when the signed
            token isn't loaded yet, so the widget is never blank. */}
        <div className="shrink-0 rounded-lg border border-border bg-bg-base p-1.5">
          <QrImage
            value={shown ?? `ROLL:${roll ?? "unknown"}`}
            size={92}
            style={{ width: 92, height: 92 }}
          />
        </div>
      </div>
    </div>
  );
}
