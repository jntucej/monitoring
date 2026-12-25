"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RolePresenceSunburst, GateVelocityHeatmap, DepartmentPresenceBars } from "@/components/presence/infographics/RolePresenceSunburst";
import { StackablePresenceInspector } from "@/components/presence/infographics/StackablePresenceInspector";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

interface MovementEvent {
  id: string;
  direction: "IN" | "OUT";
  reason: string | null;
  location_name: string;
  operator_name: string | null;
  timestamp: string;
  is_manual: boolean;
  is_correction: boolean;
  original_log_id: string | null;
  correction_reason: string | null;
}

interface DailyLedger {
  person_id?: string;
  candidate_type?: string;
  department_code?: string | null;
  first_in_at?: string | null;
  last_out_at?: string | null;
  current_presence_state?: string;
  net_face_time_mins?: number;
  compliance_state?: string;
  last_gate_id?: string | null;
  last_punch_at?: string | null;
}

interface ReconciliationFlag {
  id: string;
  anomaly_type: string;
  severity: string;
  status: string;
  created_at?: string;
}

interface TimelinePayload {
  personId?: string;
  date?: string;
  ledger?: DailyLedger[] | DailyLedger | null;
  flags?: ReconciliationFlag[];
  movementLogs?: MovementEvent[];
  freshnessTs?: string;
}

export default function AdminMovementsPage() {
  const router = useRouter();
  const [inspectorDept, setInspectorDept] = useState<string | null>(null);
  const [personId, setPersonId] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeline, setTimeline] = useState<TimelinePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTimeline = useCallback(async (id: string, d: string) => {
    if (!id.trim()) return;
    setLoading(true); setError(null);
    try {
      const res = await fetch(`/api/presence/person/${encodeURIComponent(id.trim())}/timeline?date=${encodeURIComponent(d)}`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      setTimeline((body?.data ?? body) as TimelinePayload);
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
          <div className="flex flex-wrap gap-2">
            <input
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              placeholder="Candidate UUID"
              className="flex-1 min-w-[180px] rounded-md border border-border bg-bg-elevated px-2 py-1 font-mono text-sm"
              onKeyDown={(e) => e.key === "Enter" && void loadTimeline(personId, date)}
            />
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm"
            />
            <button type="button" className="rounded-md border px-3 py-1 text-sm" onClick={() => void loadTimeline(personId, date)} disabled={loading}>
              {loading ? "Loading…" : "Load"}
            </button>
          </div>
          {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-2 text-sm">{error}</div>}
          {timeline ? (
            <div className="space-y-3" id="movements-timeline">
              <div className="rounded-lg border border-border bg-bg-surface p-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-muted mb-2">Timeline — {timeline.personId ?? "candidate"} · {timeline.date ?? date}</h3>
                <MovementTimelineCard timeline={timeline} />
              </div>
            </div>
          ) : (
            <p className="text-sm text-text-muted">No timeline loaded yet. Enter a candidate ID and a date, then click Load.</p>
          )}
        </div>
      </StackablePresenceInspector>
    </div>
  );
}

function fmt(ts: string | null | undefined): string {
  if (!ts) return "—";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString();
}

function MovementTimelineCard({ timeline }: { timeline: TimelinePayload }) {
  const ledger = Array.isArray(timeline.ledger) ? timeline.ledger[0] : timeline.ledger;
  const events = timeline.movementLogs ?? [];
  const flags = timeline.flags ?? [];

  return (
    <div className="space-y-4">
      {ledger && (
        <div className="rounded-md border border-border bg-bg-elevated p-3">
          <h4 className="text-xs font-semibold text-text-muted mb-2">Daily ledger (aggregated)</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div><span className="text-text-muted">Type:</span> {ledger.candidate_type ?? "—"}</div>
            <div><span className="text-text-muted">Department:</span> {ledger.department_code ?? "—"}</div>
            <div><span className="text-text-muted">Presence:</span> {ledger.current_presence_state ?? "—"}</div>
            <div><span className="text-text-muted">Compliance:</span> {ledger.compliance_state ?? "—"}</div>
            <div><span className="text-text-muted">First in:</span> {fmt(ledger.first_in_at)}</div>
            <div><span className="text-text-muted">Last out:</span> {fmt(ledger.last_out_at)}</div>
            <div><span className="text-text-muted">Net face time (min):</span> {ledger.net_face_time_mins ?? "—"}</div>
            <div><span className="text-text-muted">Last gate:</span> {ledger.last_gate_id ?? "—"}</div>
          </div>
        </div>
      )}

      <div>
        <h4 className="text-xs font-semibold text-text-muted mb-2">Chronological movement events ({events.length})</h4>
        {events.length === 0 ? (
          <p className="text-xs text-text-muted italic">No movement events recorded for this date.</p>
        ) : (
          <ol className="space-y-2">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="flex flex-col gap-1 rounded-md border border-border bg-bg-elevated p-2 text-xs"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`font-semibold uppercase ${ev.direction === "IN" ? "text-action-success" : "text-action-error"}`}>
                    {ev.direction}
                  </span>
                  <span className="text-text-muted">{fmt(ev.timestamp)}</span>
                  <span className="text-text-muted">·</span>
                  <span>{ev.location_name}</span>
                  {ev.operator_name && (
                    <span className="text-text-muted">(by {ev.operator_name})</span>
                  )}
                  {ev.is_manual && (
                    <span className="rounded bg-action-warning/20 px-1 text-action-warning">manual</span>
                  )}
                  {ev.is_correction && (
                    <span className="rounded bg-action-warning/20 px-1 text-action-warning">correction</span>
                  )}
                </div>
                <div className="text-text-muted">
                  {ev.reason ? `Reason: ${ev.reason}` : "No reason recorded"}
                  {ev.correction_reason ? ` · Correction: ${ev.correction_reason}` : ""}
                  {ev.original_log_id ? ` · Original log: ${ev.original_log_id}` : ""}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>

      {flags.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-text-muted mb-2">Reconciliation flags ({flags.length})</h4>
          <ul className="space-y-1">
            {flags.map((f) => (
              <li key={f.id} className="flex items-center gap-2 text-xs">
                <span className="font-semibold">{f.anomaly_type}</span>
                <span className="text-text-muted">severity: {f.severity}</span>
                <span className="text-text-muted">status: {f.status}</span>
                {f.created_at && <span className="text-text-muted">· {fmt(f.created_at)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
