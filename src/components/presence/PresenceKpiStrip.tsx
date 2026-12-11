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

/** Reusable presence KPI strip (Total, Inside Now, Present Today, Late/Short, Avg). */
export function PresenceKpiStrip({ candidateType }: { candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR" }) {
  const [rows, setRows] = useState<MatrixRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/presence/matrix?role=${candidateType}`, { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        const data = body?.data ?? body;
        if (!cancelled) setRows(Array.isArray(data?.rows) ? data.rows : []);
      } catch { if (!cancelled) setRows([]); }
    })();
    return () => { cancelled = true; };
  }, [candidateType]);
  const total = rows.length;
  const inside = rows.filter((r) => r.first_in_at && !r.last_out_at).length;
  const late = rows.filter((r) => r.compliance_state === "LATE_IN" || r.compliance_state === "SHORT_HOURS" || r.compliance_state === "EARLY_OUT").length;
  const avg = total ? Math.round(rows.reduce((s, r) => s + (r.net_face_time_mins ?? 0), 0) / total) : 0;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <div className="surface-card p-3"><p className="text-xs text-text-muted">Total</p><p className="text-xl font-bold tabular-nums">{total}</p></div>
      <div className="surface-card p-3"><p className="text-xs text-text-muted">Inside now</p><p className="text-xl font-bold tabular-nums text-action-success">{inside}</p></div>
      <div className="surface-card p-3"><p className="text-xs text-text-muted">Late / short</p><p className="text-xl font-bold tabular-nums text-action-warning">{late}</p></div>
      <div className="surface-card p-3"><p className="text-xs text-text-muted">Avg presence (min)</p><p className="text-xl font-bold tabular-nums">{avg}</p></div>
    </div>
  );
}
