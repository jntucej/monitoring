"use client";

// TodayClassAttendance — per-class, per-day attendance rollup shown on the
// /principal/people/attendance page. Fetches from /api/principal/operations
// (attendanceToday field) which aggregates attendance_records by class.
// Each row deep-links to /record/class/:id for the full roster + KPIs.

import { useApiResource } from "@/hooks/useApiResource";
import { recordHref } from "@/lib/record-access";

interface OpsResponse {
  success?: boolean;
  data: {
    attendanceToday?: Array<{
      class_id: string;
      department_id: string;
      year: number;
      section: string;
      enrolled: number;
      present: number;
    }>;
  };
}

export function TodayClassAttendance() {
  const { data, loading } = useApiResource<OpsResponse>(
    "/api/principal/operations",
    { ttlMs: 30_000 },
  );

  const rows = data?.data?.attendanceToday ?? [];
  if (loading) {
    return (
      <div className="surface-card p-4 text-xs text-text-muted">
        Loading today's attendance…
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="surface-card p-4 text-xs text-text-muted">
        No attendance data recorded for today yet.
      </div>
    );
  }

  const totalEnrolled = rows.reduce((s, r) => s + Number(r.enrolled ?? 0), 0);
  const totalPresent = rows.reduce((s, r) => s + Number(r.present ?? 0), 0);
  const totalAbsent = totalEnrolled - totalPresent;
  const overallPct = totalEnrolled > 0 ? Math.round((totalPresent / totalEnrolled) * 100) : null;

  return (
    <div className="surface-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-primary">
          Today&apos;s class attendance
        </h3>
        <span className="text-[11px] text-text-muted">
          {rows.length} classes · {totalPresent}/{totalEnrolled} present
          {overallPct != null ? ` (${overallPct}%)` : ""}
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="text-left text-[10px] uppercase tracking-wide text-text-muted border-b border-border">
              <th className="py-1.5 pr-2">Class</th>
              <th className="py-1.5 pr-2">Batch</th>
              <th className="py-1.5 text-right">Enrolled</th>
              <th className="py-1.5 text-right">Present</th>
              <th className="py-1.5 text-right">Absent</th>
              <th className="py-1.5 text-right">%</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const label = `${String(r.department_id ?? "")} Y${String(r.year)} ${String(r.section)}`.trim();
              const enrolled = Number(r.enrolled ?? 0);
              const present = Number(r.present ?? 0);
              const absent = Math.max(0, enrolled - present);
              const pct = enrolled > 0 ? Math.round((present / enrolled) * 100) : null;
              return (
                <tr key={r.class_id} className="border-b border-border/50 hover:bg-bg-elevated/40">
                  <td className="py-1.5 pr-2">
                    <a href={recordHref("class", r.class_id)} className="font-mono text-text-primary hover:underline">
                      {label}
                    </a>
                  </td>
                  <td className="py-1.5 pr-2 text-text-muted">{String(r.section)}</td>
                  <td className="py-1.5 text-right font-mono text-text-muted">{enrolled}</td>
                  <td className="py-1.5 text-right font-mono text-action-success">{present}</td>
                  <td className="py-1.5 text-right font-mono text-action-danger">{absent}</td>
                  <td className="py-1.5 text-right font-mono">
                    <span className={pct != null && pct < 60 ? "text-action-danger" : "text-text-primary"}>
                      {pct != null ? `${pct}%` : "—"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
