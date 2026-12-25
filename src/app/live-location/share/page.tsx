"use client";

import { useEffect, useState } from "react";
import { LiveLocationPanel } from "@/components/shared/LiveLocationPanel";

/**
 * /live-location/share?token=... — public, no-login live-location view.
 *
 * Anyone holding a valid (unexpired, correctly-signed) share link sees the
 * 2D campus map with the pings the sharer was allowed to see. The token was
 * minted under the sharer's own scope rules, so this page can never leak
 * data the sharer wasn't permitted to view.
 *
 * The token is embedded in the URL; when it expires or is tampered with the
 * panel surfaces the error from the public API.
 */
export default function LiveLocationSharePage() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get("token"));
    setReady(true);
  }, []);

  if (!ready) return null;

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="surface-card bg-bg-surface p-6 max-w-md text-center">
          <p className="text-sm text-[var(--text-primary)]">
            No share link provided. Ask an admin or supervisor to send you a
            live-location link.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-base)]">
      <div className="p-4 sm:p-6 space-y-4">
        <div>
          <h1 className="text-lg font-bold text-[var(--text-primary)]">
            Live Location
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Shared view — only the people this link was authorised to show.
          </p>
        </div>
        <LiveLocationPanel shareToken={token} height="420px" />
      </div>
    </div>
  );
}
