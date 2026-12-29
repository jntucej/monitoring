"use client";

import { useState } from "react";
import { ShieldAlert } from "lucide-react";

export function RequestSecurityPresence() {
  const [status, setStatus] = useState<string | null>(null);

  async function request() {
    if (!("geolocation" in navigator)) {
      setStatus("Geolocation unavailable");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const r = await fetch("/api/student/security-presence", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            radius_m: 500,
          }),
        });
        const j = await r.json();
        if (r.ok)
          setStatus(
            `Security dispatched: ${j?.data?.assigned_guard?.name ?? "queued"}`,
          );
        else setStatus(j?.error?.message || "Failed");
      },
      () => setStatus("Location permission denied"),
    );
  }

  return (
    <div className="rounded-2xl border border-border bg-bg-surface p-4 space-y-2">
      <button
        onClick={request}
        className="flex items-center gap-2 rounded-md bg-action-danger px-3 py-2 text-sm text-white"
      >
        <ShieldAlert className="h-4 w-4" /> Request security presence nearby
      </button>
      {status && <p className="text-xs text-text-muted">{status}</p>}
    </div>
  );
}
