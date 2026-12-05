"use client";

import { useEffect, useState } from "react";

interface Guard { id: string; name: string; latitude: number | null; longitude: number | null; accuracy_m: number | null; updated_at: string | null; status: string; }
interface Request { id: string; requester_name: string | null; latitude: number; longitude: number; radius_m: number; assigned_guard_id: string | null; assigned_guard_name: string | null; status: string; created_at: string; }

export function LiveGuardsPanel() {
  const [guards, setGuards] = useState<Guard[]>([]);
  const [requests, setRequests] = useState<Request[]>([]);

  async function load() {
    const r = await fetch("/api/supervisor/guards/live");
    const j = await r.json();
    setGuards(j?.data?.guards ?? []);
    setRequests(j?.data?.requests ?? []);
  }

  useEffect(() => { load(); const t = setInterval(load, 15_000); return () => clearInterval(t); }, []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-bg-surface p-4">
        <h2 className="mb-2 text-sm font-semibold text-text-primary">Live Guards ({guards.filter(g=>g.status==="online").length} online)</h2>
        <ul className="space-y-1 text-xs">
          {guards.map(g => (
            <li key={g.id} className="flex justify-between">
              <span>{g.name}</span>
              <span className={g.status === "online" ? "text-action-primary" : "text-action-danger"}>
                {g.status} {g.updated_at ? new Date(g.updated_at).toLocaleTimeString() : "—"}
              </span>
            </li>
          ))}
          {guards.length === 0 && <li className="text-text-muted">No guards</li>}
        </ul>
      </div>
      <div className="rounded-2xl border border-border bg-bg-surface p-4">
        <h2 className="mb-2 text-sm font-semibold text-text-primary">Security Presence Requests</h2>
        <ul className="space-y-1 text-xs">
          {requests.map(r => (
            <li key={r.id} className="flex justify-between">
              <span>{r.requester_name ?? "Student"} → {r.assigned_guard_name ?? "unassigned"}</span>
              <span className="text-text-muted">{r.status} · {new Date(r.created_at).toLocaleTimeString()}</span>
            </li>
          ))}
          {requests.length === 0 && <li className="text-text-muted">No requests</li>}
        </ul>
      </div>
    </div>
  );
}
