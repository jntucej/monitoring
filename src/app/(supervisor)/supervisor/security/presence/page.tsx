"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useState } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { RefreshCw, History } from "lucide-react";

interface Req { id: string; requester_name: string | null; roll_number: string | null; latitude: number; longitude: number; radius_m: number; assigned_guard_name: string | null; status: string; created_at: string; resolved_at: string | null; }

export default function SecurityPresenceHistoryPage() {
  const [rows, setRows] = useState<Req[]>([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    const r = await fetch("/api/supervisor/security-presence/history");
    const j = await r.json();
    setRows(j?.data?.requests ?? []);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Security", href: "/supervisor/security/presence" }, { label: "Presence history" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="History of all security presence requests raised by students"
        contextLabel="Security Presence History"
        statusSummary="Every request, assigned guard, status and timestamp."
        why="Audit trail for security response and dispatch."
        primaryAction={{ label: "Live Guards", href: "/supervisor/team/shifts" }}
      />
      <div className="flex gap-2">
        <button onClick={load} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="min-w-full text-sm">
          <thead className="bg-bg-elevated">
            <tr>
              <th className="px-3 py-2 text-left">Requester</th>
              <th className="px-3 py-2 text-left">Roll</th>
              <th className="px-3 py-2 text-left">Assigned Guard</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">When</th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && <tr><td colSpan={5} className="px-3 py-4 text-center text-text-muted">Loading…</td></tr>}
            {rows.map(r => (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2">{r.requester_name ?? "—"}</td>
                <td className="px-3 py-2 font-mono">{r.roll_number ?? "—"}</td>
                <td className="px-3 py-2">{r.assigned_guard_name ?? "unassigned"}</td>
                <td className="px-3 py-2">{r.status}</td>
                <td className="px-3 py-2 text-xs text-text-muted">{new Date(r.created_at).toLocaleString()}</td>
              </tr>
            ))}
            {rows.length === 0 && !loading && <tr><td colSpan={5} className="px-3 py-4 text-center text-text-muted">No requests</td></tr>}
          </tbody>
        </table>
      </div>
      <DrillDownNav links={ [
  { href: "/supervisor/security", label: "Security ops" },
  { href: "/supervisor/team/posts", label: "Guard posts" },
  { href: "/supervisor/gates/live", label: "Live gates" },
] } />
</div>
  );
}
