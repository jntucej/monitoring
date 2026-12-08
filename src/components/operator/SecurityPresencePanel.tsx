"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, History, Navigation } from "lucide-react";

interface Req { id: string; requester_name: string | null; status: string; created_at: string; distance_m: number | null; bearing: string | null; }

export function SecurityPresencePanel() {
  const [requests, setRequests] = useState<Req[]>([]);
  const [popup, setPopup] = useState<Req | null>(null);
  const [seen, setSeen] = useState<Set<string>>(new Set());

  async function load() {
    let r: Response;
    try {
      r = await fetch("/api/operator/security-presence");
    } catch {
      // Network failure (kiosk offline, etc.) — keep last known state, no crash.
      return;
    }
    if (!r.ok) return; // 401/403/404: don't spam, don't parse an error envelope as data.
    const j = await r.json().catch(() => null);
    if (!j) return;
    const list: Req[] = Array.isArray(j?.data?.requests) ? j.data.requests : [];
    setRequests(list);
    const open = list.find(x => x.status === "open" || x.status === "assigned");
    if (open && !seenRef.current.has(open.id)) {
      setPopup(open);
      setSeen(s => new Set(s).add(open.id));
    }
  }

  // Poll on a stable interval. The load() closure below captures `seen`
  // through a ref that is kept in sync via an effect, so acknowledging a popup
  // never restarts the 10s timer (the original [seen] dependency did).
  const seenRef = useRef(seen);
  useEffect(() => {
    seenRef.current = seen;
    load();
    const t = setInterval(load, 10_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-3">
      {popup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="rounded-2xl bg-bg-elevated p-6 max-w-sm w-full space-y-3">
            <div className="flex items-center gap-2 text-action-danger">
              <Bell className="h-5 w-5" />
              <h2 className="font-semibold">Security presence requested</h2>
            </div>
            <p className="text-sm">{popup.requester_name ?? "Student"} needs security nearby.</p>
            {popup.distance_m != null && (
              <p className="text-sm font-mono flex items-center gap-1">
                <Navigation className="h-4 w-4" /> {popup.distance_m}m {popup.bearing}
              </p>
            )}
            <button onClick={() => setPopup(null)} className="w-full rounded-md bg-action-primary px-3 py-2 text-sm text-white">Acknowledge</button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-border bg-bg-surface p-4">
        <h2 className="mb-2 text-sm font-semibold flex items-center gap-2"><History className="h-4 w-4" /> Security Presence History</h2>
        <ul className="space-y-1 text-xs">
          {requests.map(r => (
            <li key={r.id} className="flex justify-between gap-2">
              <span>{r.requester_name ?? "Student"}</span>
              <span className="font-mono">{r.distance_m != null ? `${r.distance_m}m ${r.bearing}` : "—"} · {r.status}</span>
            </li>
          ))}
          {requests.length === 0 && <li className="text-text-muted">No requests</li>}
        </ul>
      </div>
    </div>
  );
}
