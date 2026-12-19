"use client";
import React, { useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface MatrixRow {
  candidate_type: string;
  net_face_time_mins: number;
  compliance_state: string;
  first_in_at: string | null;
  last_out_at: string | null;
}

/**
 * Reusable presence KPI strip over the *daily face-time ledger*
 * (`/api/presence/matrix` → `daily_face_time_ledger`), not over the roster:
 * each row is one ledger entry for the selected candidate type and day.
 * "Total" is therefore the number of ledger rows, not the headcount of the
 * role — the two numbers are different populations and must not be
 * conflated. Ledger rows only exist for days where face-time accounting has
 * populated the table, so an empty result is an honest empty state.
 */
export function PresenceKpiStrip({ candidateType }: { candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR" }) {
  const [rows, setRows] = useState<MatrixRow[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/presence/matrix?role=${candidateType}`, { headers: getAuthHeaders() });
        if (!res.ok) { if (!cancelled) { setRows([]); setFailed(true); } return; }
        const body = await res.json().catch(() => ({}));
        const data = body?.data ?? body;
        if (!cancelled) { setRows(Array.isArray(data?.rows) ? data.rows : []); setFailed(false); }
      } catch { if (!cancelled) { setRows([]); setFailed(true); } }
    })();
    return () => { cancelled = true; };
  }, [candidateType]);

  const total = rows.length;
  const inside = rows.filter((r) => r.first_in_at && !r.last_out_at).length;
  const late = rows.filter((r) => r.compliance_state === "LATE_IN" || r.compliance_state === "SHORT_HOURS" || r.compliance_state === "EARLY_OUT").length;
  const avg = total ? Math.round(rows.reduce((s, r) => s + (r.net_face_time_mins ?? 0), 0) / total) : 0;

  if (failed) {
    return (
      <div className="surface-card p-3 text-xs text-text-muted" role="status">
        Daily face-time ledger unavailable for this view.
      </div>
    );
  }

  const value = (n: number) => (total === 0 ? "—" : String(n));

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="surface-card p-3"><p className="text-xs text-text-muted">Ledger rows</p><p className="text-xl font-bold tabular-nums">{value(total)}</p></div>
        <div className="surface-card p-3"><p className="text-xs text-text-muted">Inside now</p><p className="text-xl font-bold tabular-nums text-action-success">{value(inside)}</p></div>
        <div className="surface-card p-3"><p className="text-xs text-text-muted">Late / short</p><p className="text-xl font-bold tabular-nums text-action-warning">{value(late)}</p></div>
        <div className="surface-card p-3"><p className="text-xs text-text-muted">Avg face time (min)</p><p className="text-xl font-bold tabular-nums">{value(avg)}</p></div>
      </div>
      <p className="text-[11px] text-text-muted mt-1">
        Daily face-time ledger for this candidate type — not a roster headcount.
      </p>
    </div>
  );
}
