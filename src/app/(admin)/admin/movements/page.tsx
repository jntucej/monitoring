"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RolePresenceSunburst, GateVelocityHeatmap, DepartmentPresenceBars } from "@/components/presence/infographics/RolePresenceSunburst";
import { StackablePresenceInspector } from "@/components/presence/infographics/StackablePresenceInspector";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

export default function AdminMovementsPage() {
  const router = useRouter();
  const [inspectorDept, setInspectorDept] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [timeline, setTimeline] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTimeline = useCallback(async (id: string) => {
    if (!id.trim()) return;
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/presence/person/${encodeURIComponent(id.trim())}/timeline`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      setTimeline(body?.data ?? body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (inspectorDept) { setTimeline(null); setPersonId(""); } }, [inspectorDept]);

  const [feed, setFeed] = useState<{ events: Array<Record<string, unknown>>; heatmap: Array<{ gate: string; hour: number; count: number }> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/movements/feed`, { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        if (!cancelled) setFeed(body?.data ?? body);
      } catch { if (!cancelled) setFeed(null); }
    })();
    return () => { cancelled = true; };
  }, []);

  const evt = feed?.events ?? [];
  const byType = (t: string) => evt.filter((e) => String(e.candidate_type ?? "") === t);
  const ringFor = (t: string, label: string) => {
    const rows = byType(t);
    const inside = rows.filter((r) => r.first_in_at && !r.last_out_at).length;
    return { candidateType: t as never, label, insidePct: rows.length ? Math.round((inside / rows.length) * 100) : 0, avgNetMins: 0, targetMins: 480, href: `/admin/movements?role=${t}` };
  };
  const rings = [
    ringFor("STUDENT", "Students"),
    ringFor("FACULTY", "Faculty"),
    ringFor("STAFF", "Staff"),
    ringFor("WORKER", "Workers"),
    ringFor("OPERATOR", "Operators / Guards"),
  ];

  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Movement & Presence Ledger"
        purpose="Unified 5-role movement and in-college presence ledger"
        why="Every GATE_IN/GATE_OUT punch, pass, and unmatched anomaly across all candidate groups."
        statusSummary="Click any ring or heatmap cell to drill into a person or gate-hour."
      />
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">People Presence — 5-role matrix</h2>
        <RolePresenceSunburst rings={rings} />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Department presence vs. target</h2>
        <DepartmentPresenceBars
          rows={(() => {
            const m = new Map<string, { total: number; compliant: number }>();
            for (const e of evt) {
              const d = String(e.department_code ?? "—") || "—";
              const cur = m.get(d) ?? { total: 0, compliant: 0 };
              cur.total += 1;
              if (String(e.compliance_state ?? "") === "ON_TRACK") cur.compliant += 1;
              m.set(d, cur);
            }
            return Array.from(m.entries()).map(([label, v]) => ({ label, pct: v.total ? Math.round((v.compliant / v.total) * 100) : 0, targetPct: 75 }));
          })()}
          onSelect={(label) => setInspectorDept(label)}
        />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">24-hour gate velocity</h2>
        <GateVelocityHeatmap data={feed?.heatmap ?? []} onCell={(gate, hour) => router.push(`/admin/movements?gate=${encodeURIComponent(gate)}&hour=${hour}`)} />
      </section>
      <StackablePresenceInspector open={!!inspectorDept} onClose={() => setInspectorDept(null)} title={inspectorDept ?? ""}>
        <div className="space-y-3">
          <p className="text-sm text-text-muted">Department-scoped presence drill. Enter a candidate ID to load their daily timeline.</p>
          <div className="flex gap-2">
            <input
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              placeholder="Candidate UUID"
              className="flex-1 rounded-md border border-border bg-bg-elevated px-2 py-1 font-mono text-sm"
              onKeyDown={(e) => e.key === "Enter" && void loadTimeline(personId)}
            />
            <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={() => void loadTimeline(personId)} disabled={loading}>
              {loading ? "Loading…" : "Load"}
            </button>
          </div>
          {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-2 text-sm">{error}</div>}
          {timeline ? (
            <pre className="overflow-x-auto rounded-md bg-bg-elevated p-3 text-xs">{JSON.stringify(timeline, null, 2)}</pre>
          ) : (
            <p className="text-sm text-text-muted">No timeline loaded yet.</p>
          )}
        </div>
      </StackablePresenceInspector>
    </div>
  );
}
