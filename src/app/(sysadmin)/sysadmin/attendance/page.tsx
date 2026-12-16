"use client";
import { errMsg } from "@/lib/err-msg";
import { useEffect, useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { EntityInspector, KVPairs, ActionRow, InspectorButton } from "@/components/shared/EntityInspector";
import { CalendarDays, CheckCircle2, XCircle, Clock } from "lucide-react";
import type { Scan, Student } from "@/lib/types";
import { useApi } from "@/hooks/useApi";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { cn } from "@/lib/utils";

interface Row {
  roll: string;
  name: string;
  department: string;
  timeIn: string | null;
  timeOut: string | null;
  status: "present" | "absent" | "late";
  lastTimestamp: string | null;
}

const STATUS_BADGE: Record<Row["status"], string> = {
  present: "border-action-success/25 bg-action-success/10 text-action-success",
  late: "border-action-warning/25 bg-action-warning/10 text-action-warning",
  absent: "border-action-danger/25 bg-action-danger/10 text-action-danger",
};

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function StatusPill({ status }: { status: Row["status"] }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold capitalize",
        STATUS_BADGE[status],
      )}
    >
      {status === "present" ? (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      ) : status === "absent" ? (
        <XCircle className="size-3.5" aria-hidden="true" />
      ) : (
        <Clock className="size-3.5" aria-hidden="true" />
      )}
      <span>{status}</span>
    </span>
  );
}

/**
 * SysAdmin Attendance — ported from the admin console so the root operator can
 * review daily student attendance (present/late/absent by date).
 */
export default function SysAdminAttendancePage() {
  const api = useApi();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [active, setActive] = useState<Row | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [logsRes, stuRes] = await Promise.all([
          fetch(`/api/gate/logs?date=${date}&limit=1000`, { headers: api.getHeaders(), cache: "no-store" }),
          fetch(`/api/students`, { headers: api.getHeaders(), cache: "no-store" }),
        ]);
        if (!logsRes.ok || !stuRes.ok) throw new Error("Failed to fetch attendance logs or student list");
        const logsJson = await logsRes.json();
        const stuJson = await stuRes.json();
        if (cancelled) return;
        const logs: Scan[] = logsJson?.data?.logs ?? [];
        const students: Student[] = stuJson?.data ?? [];

        const byRoll: Record<string, Row> = {};
        for (const s of students) {
          const key = s.uniqueId || s.roll || "";
          if (!key) continue;
          byRoll[key] = { roll: key, name: s.fullName || s.name || "", department: s.department || "", timeIn: null, timeOut: null, status: "absent", lastTimestamp: null };
        }
        for (const log of logs) {
          const row = (byRoll[log.roll] ??= { roll: log.roll, name: log.name, department: log.department || "", timeIn: null, timeOut: null, status: "absent", lastTimestamp: null });
          if (log.direction === "IN") { if (!row.timeIn) row.timeIn = log.timestamp; }
          else if (log.direction === "OUT") { row.timeOut = log.timestamp; }
          row.lastTimestamp = log.timestamp;
        }
        for (const r of Object.values(byRoll)) {
          if (!r.timeIn) r.status = "absent";
          else {
            const inTime = new Date(r.timeIn);
            const cutoff = new Date(r.timeIn);
            cutoff.setHours(9, 15, 0, 0);
            r.status = inTime > cutoff ? "late" : "present";
          }
        }
        const present = Object.values(byRoll).filter((r) => r.timeIn || r.timeOut);
        const absent = Object.values(byRoll).filter((r) => !r.timeIn && !r.timeOut).slice(0, 50);
        setRows([...present, ...absent]);
      } catch (err) {
        if (!cancelled) setError(errMsg(err) || "Failed to load attendance data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [date, api]);

  const stats = {
    present: rows.filter((r) => r.status === "present").length,
    late: rows.filter((r) => r.status === "late").length,
    absent: rows.filter((r) => r.status === "absent").length,
  };

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"]}>
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
        <ContextSituationBar
          roleLabel="System Admin"
          contextLabel="Student Daily Attendance"
          purpose="Audit campus-wide daily student check-ins, resolve time-in/time-out discrepancies, and verify presence rosters."
          statusSummary={`${rows.length} total student attendance records loaded for date ${date} with ${stats.present} verified present.`}
          why="Accurate attendance logs substantiate curfew adherence, satisfy university compliance mandates, and feed outpass decision workflows."
          primaryAction={{ label: "SysAdmin Overview", href: "/sysadmin" }}
          secondaryAction={{ label: "Analytics", href: "/sysadmin/analytics" }}
        />
        <PageHeader title="Attendance" subtitle="Daily student attendance records" />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-text-muted">Select a date to view gate attendance</p>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-label="Attendance date"
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-auto"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
            <p className="text-2xl font-bold tabular-nums text-action-success">{stats.present}</p>
            <p className="text-xs text-text-muted">Present</p>
          </div>
          <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
            <p className="text-2xl font-bold tabular-nums text-action-warning">{stats.late}</p>
            <p className="text-xs text-text-muted">Late</p>
          </div>
          <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
            <p className="text-2xl font-bold tabular-nums text-action-danger">{stats.absent}</p>
            <p className="text-xs text-text-muted">Absent</p>
          </div>
        </div>

        <section className="surface-card min-w-0 overflow-hidden bg-bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <CalendarDays className="size-5 text-action-primary" aria-hidden="true" />
              {new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
            </h2>
            <span className="text-sm text-text-muted">
              {loading ? "Loading…" : `${rows.length} record${rows.length === 1 ? "" : "s"}`}
            </span>
          </div>
          <DataTable
            mobileLayout="cards"
            onRowClick={(r) => setActive(r)}
            columns={[
              { header: "Student", accessor: (r) => r.name, className: "font-medium" },
              { header: "Roll No", accessor: (r) => r.roll, className: "font-mono text-text-muted" },
              {
                header: "Status",
                accessor: (r) => <StatusPill status={r.status} />,
              },
              { header: "Time In", accessor: (r) => fmtTime(r.timeIn), className: "text-text-muted" },
              { header: "Time Out", accessor: (r) => fmtTime(r.timeOut), className: "text-text-muted" },
            ]}
            data={rows}
            loading={loading}
            error={error}
            emptyMessage="No attendance records for this date."
            keyExtractor={(r) => r.roll}
          />
        </section>

        <EntityInspector
          inspection={active ? {
            kind: "attendance",
            title: active.name,
            subtitle: active.roll,
            status: <StatusPill status={active.status} />,
            sections: [
              {
                title: "Overview",
                content: (
                  <KVPairs
                    items={[
                      { label: "Roll", value: <span className="font-mono text-xs">{active.roll}</span> },
                      { label: "Department", value: active.department || "—" },
                      { label: "Time in", value: fmtTime(active.timeIn) },
                      { label: "Time out", value: fmtTime(active.timeOut) },
                    ]}
                  />
                ),
              },
              {
                title: "Context",
                content: (
                  <p className="text-xs text-text-muted">Daily student attendance record — {date}.</p>
                ),
              },
              {
                title: "Actions",
                content: (
                  <ActionRow>
                    <InspectorButton variant="ghost" href="/sysadmin/students">
                      View student directory
                    </InspectorButton>
                  </ActionRow>
                ),
              },
            ],
          } : null}
          onClose={() => setActive(null)}
        />
      </div>
    </AuthGuard>
  );
}
