"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { QRCode } from "react-qrcode-logo";

interface QrPayload {
  qr: string;
  counter: number;
  expires_in_s: number;
  already_scanned: boolean;
  session: { meal_date: string; meal_type: string };
}

interface PollItem {
  id: string;
  proposed_item: string;
  meal_type: string;
  closes_at: string;
}

function apiMessage(body: unknown, fallback: string): string {
  const b = body as { message?: unknown; error?: unknown } | null;
  if (typeof b?.message === "string" && b.message) return b.message;
  if (typeof b?.error === "string" && b.error) return b.error;
  const nested = b?.error as { message?: unknown } | undefined;
  if (typeof nested?.message === "string" && nested.message) return nested.message;
  return fallback;
}

export default function StudentMessQrPage() {
  const [qrData, setQrData] = useState<QrPayload | null>(null);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadQr = useCallback(() => {
    fetch("/api/mess/my-qr")
      .then((r) => r.json())
      .then((j) => {
        if (j?.data?.qr) {
          setQrData(j.data);
          setError(null);
        } else {
          setQrData(null);
          setError(apiMessage(j, "No active meal session"));
        }
      })
      .catch(() => setError("Failed to load rotating QR"));
  }, []);

  useEffect(() => {
    loadQr();
    fetch("/api/mess/interest-polls?status=open")
      .then((r) => r.json())
      .then((j) => setPolls(j?.data?.polls ?? []))
      .catch(() => {});
  }, [loadQr]);

  // Re-issue exactly when the current step expires instead of on a fixed
  // timer — a token fetched late in a 30s step would otherwise sit expired on
  // screen until the next poll.
  useEffect(() => {
    if (!qrData) return;
    const id = setTimeout(loadQr, Math.max(2, qrData.expires_in_s) * 1000);
    return () => clearTimeout(id);
  }, [qrData, loadQr]);

  async function vote(pollId: string, v: "yes" | "maybe" | "no") {
    await fetch(`/api/mess/interest-polls/${pollId}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vote: v }),
    });
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-text-primary">My Rotating Mess Token</h1>
        <div className="flex gap-3 text-xs">
          <Link href="/student/mess/token" className="text-primary hover:underline">Menu &amp; token →</Link>
          <Link href="/student/mess/reviews" className="text-primary hover:underline">Rate meals →</Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-border bg-bg-surface p-4 text-sm text-text-muted">
          {error}
        </div>
      )}

      {qrData && (
        <div className="rounded-xl border border-border bg-bg-surface p-5 text-center">
          <div className="text-sm font-semibold uppercase text-primary">
            {qrData.session.meal_type} • {qrData.session.meal_date}
          </div>
          <div className="mt-4 flex justify-center rounded-xl bg-white p-4">
            <QRCode value={qrData.qr} size={220} qrStyle="dots" eyeRadius={8} />
          </div>
          <div className="mt-3 text-xs text-text-muted">
            Rotates every 30s (refresh in ~{qrData.expires_in_s}s) • Counter #
            {qrData.counter}
            {qrData.already_scanned ? " • Already scanned this session" : ""}
          </div>
          <details className="mt-2 text-left">
            <summary className="cursor-pointer text-[11px] text-text-muted">
              Show code for manual entry
            </summary>
            <p className="mt-1 break-all font-mono text-[10px] text-text-primary">{qrData.qr}</p>
          </details>
        </div>
      )}

      {polls.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-text-primary">Open Dish Interest Polls</h2>
          {polls.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-xl border border-border bg-bg-surface p-4"
            >
              <div>
                <div className="font-medium text-text-primary">{p.proposed_item}</div>
                <div className="text-xs text-text-muted">{p.meal_type}</div>
              </div>
              <div className="flex gap-1.5">
                <Link
                  href="/student/mess/token"
                  className="shrink-0 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium text-text-muted hover:bg-bg-elevated"
                >
                  Menu
                </Link>
                {(["yes", "maybe", "no"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => vote(p.id, v)}
                    className="rounded border border-border px-2.5 py-1 text-xs font-medium uppercase text-text-primary hover:bg-bg-surface"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}      <DrillDownNav links={ [
  { href: "/student", label: "Home" },
] } />

    </div>
  );
}
