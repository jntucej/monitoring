"use client";

// TodayClassAttendance — per-class, per-day attendance rollup shown on the
// /principal/people/attendance page. Fetches from /api/principal/operations
// (attendanceToday field) which aggregates attendance_records by class.
// Each row deep-links to /record/class/:id for the full roster + KPIs.

import { useApiResource } from "@/hooks/useApiResource";
import { recordHref } from "@/lib/record-access";
import { Loader2 } from "lucide-react";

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
  const { data, loading, error } = useApiResource<OpsResponse>(
    "/api/principal/operations",
    { ttlMs: 30_000 },
  );

  const rows = data?.data?.attendanceToday ?? [];
  if (loading) {
    return (
      <div className="surface-card flex items-center gap-2 p-4 text-sm text-text-muted" role="status">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        Loading today&apos;s attendance…
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-action-danger/25 bg-action-danger/10 p-3 text-sm text-action-danger">
        Failed to load today&apos;s attendance. {error}
      </div>
    );
  }
  if (rows.length === 0) {
    return (
      <div className="surface-card p-4 text-sm text-text-muted">
        No attendance data recorded for today yet.
      </div>
    );
  }

  const totalEnrolled = rows.reduce((s, r) => s + Number(r.enrolled ?? 0), 0);
  const totalPresent = rows.reduce((s, r) => s + Number(r.present ?? 0), 0);
  const overallPct = totalEnrolled > 0 ? Math.round((totalPresent / totalEnrolled) * 100) : null;

  return (
    <section className="surface-card min-w-0 p-4">
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-semibold text-text-primary">
          Today&apos;s class attendance
        </h3>
        <span className="text-xs tabular-nums text-text-muted">
          {rows.length} classes · {totalPresent}/{totalEnrolled} present
          {overallPct != null ? ` (${overallPct}%)` : ""}
        </span>
      </div>

      {/* Mobile cards */}
      <ul className="divide-y divide-border md:hidden">
        {rows.map((r) => {
          const label = `${String(r.department_id ?? "")} Y${String(r.year)} ${String(r.section)}`.trim();
          const enrolled = Number(r.enrolled ?? 0);
          const present = Number(r.present ?? 0);
          const absent = Math.max(0, enrolled - present);
          const pct = enrolled > 0 ? Math.round((present / enrolled) * 100) : null;
          return (
            <li key={r.class_id} className="py-3">
              <div className="flex items-start justify-between gap-2">
                <a
                  href={recordHref("class", r.class_id)}
                  className="min-w-0 truncate font-mono text-sm font-semibold text-action-info hover:underline"
                >
                  {label}
                </a>
                <span className={`shrink-0 text-sm font-bold tabular-nums ${pct != null && pct < 60 ? "text-action-danger" : "text-text-primary"}`}>
                  {pct != null ? `${pct}%` : "—"}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
                <span>Enrolled {enrolled}</span>
                <span className="text-action-success">Present {present}</span>
                <span className="text-action-danger">Absent {absent}</span>
              </div>
            </li>
          );
        })}
      </ul>

      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[10px] uppercase tracking-wide text-text-muted">
              <th className="py-2 pr-2 font-bold">Class</th>
              <th className="py-2 pr-2 font-bold">Batch</th>
              <th className="py-2 text-right font-bold">Enrolled</th>
              <th className="py-2 text-right font-bold">Present</th>
              <th className="py-2 text-right font-bold">Absent</th>
              <th className="py-2 text-right font-bold">%</th>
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
                  <td className="py-2 pr-2">
                    <a href={recordHref("class", r.class_id)} className="font-mono text-text-primary hover:underline">
                      {label}
                    </a>
                  </td>
                  <td className="py-2 pr-2 text-text-muted">{String(r.section)}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-text-muted">{enrolled}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-action-success">{present}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-action-danger">{absent}</td>
                  <td className="py-2 text-right font-mono tabular-nums">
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
    </section>
  );
}
