"use client";
import { errMsg } from "@/lib/err-msg";

import { useEffect, useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { EntityInspector, KVPairs, ActionRow, InspectorButton } from "@/components/shared/EntityInspector";
import { CommandPivotDrawer, type CommandPivotTarget } from "@/components/nav/level3/CommandPivotDrawer";
import { CalendarDays, CheckCircle2, XCircle, Clock } from "lucide-react";
import type { Scan, Student } from "@/lib/types";
import { useApi } from "@/hooks/useApi";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WorkforceAttendancePanel } from "@/components/admin/WorkforceAttendancePanel";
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
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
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

export default function AdminAttendancePage() {
  const api = useApi();

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [active, setActive] = useState<Row | null>(null);
  const [pivot, setPivot] = useState<CommandPivotTarget | null>(null);
  // "students" is the class-register view; "workforce" is the staff / faculty /
  // security / worker gate-movement ledger (see WorkforceAttendancePanel).
  const [view, setView] = useState<"students" | "workforce">("students");

  const handleRowClick = (r: Row) => {
    setActive(r);
    setPivot({
      kind: "student",
      id: r.roll,
      title: r.name,
      subtitle: `${r.department || "Unknown dept"} · ${r.status} · ${date}`,
      fullRoute: `/admin/students/${r.roll}`,
      relatedLinks: [
        { label: "Gate Logs", href: "/admin/attendance" },
        { label: "Student Directory", href: "/admin/students" },
        { label: "Gate Overview", href: "/admin/gates" },
        { label: "Incidents", href: "/admin/alerts" },
        { label: "Hostel", href: "/admin/occupancy" },
        { label: "Reports", href: "/admin/reports" },
      ],
    });
  };

  useEffect(() => {
    if (view !== "students") return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [logsRes, stuRes] = await Promise.all([
          fetch(`/api/gate/logs?date=${date}&limit=1000`, { headers: api.getHeaders(), cache: "no-store" }),
          fetch(`/api/students`, { headers: api.getHeaders(), cache: "no-store" }),
        ]);

        if (!logsRes.ok || !stuRes.ok) {
          throw new Error("Failed to fetch attendance logs or student list");
        }

        const logsJson = await logsRes.json();
        const stuJson = await stuRes.json();
        if (cancelled) return;

        const logs: Scan[] = logsJson?.data?.logs ?? [];
        const students: Student[] = Array.isArray(stuJson?.data) ? stuJson.data : (Array.isArray(stuJson?.data?.items) ? stuJson.data.items : []);

        // For each student: find first IN and last OUT of the day
        const byRoll: Record<string, Row> = {};
        for (const s of students) {
          const key = s.uniqueId || s.roll || "";
          if (!key) continue;
          byRoll[key] = {
            roll: key,
            name: s.fullName || s.name || "",
            department: s.department || "",
            timeIn: null,
            timeOut: null,
            status: "absent",
            lastTimestamp: null,
          };
        }
        for (const log of logs) {
          const row = (byRoll[log.roll] ??= {
            roll: log.roll,
            name: log.name,
            department: log.department || "",
            timeIn: null,
            timeOut: null,
            status: "absent",
            lastTimestamp: null,
          });
          if (log.direction === "IN") {
            if (!row.timeIn) row.timeIn = log.timestamp;
          } else if (log.direction === "OUT") {
            row.timeOut = log.timestamp;
          }
          row.lastTimestamp = log.timestamp;
        }
        // Determine status: present if timeIn, late if timeIn > 9:15am, absent if no timeIn
        for (const r of Object.values(byRoll)) {
          if (!r.timeIn) {
            r.status = "absent";
          } else {
            const inTime = new Date(r.timeIn);
            const cutoff = new Date(r.timeIn);
            cutoff.setHours(9, 15, 0, 0);
            r.status = inTime > cutoff ? "late" : "present";
          }
        }
        // Only show students that had any activity today OR mark as absent (capped)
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
    return () => {
      cancelled = true;
    };
  }, [date, view]);

  const stats = {
    present: rows.filter((r) => r.status === "present").length,
    late: rows.filter((r) => r.status === "late").length,
    absent: rows.filter((r) => r.status === "absent").length,
  };

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor attendance for campus operations."
        why={
          view === "students"
            ? "Changes here update students' attendance % and the 75% minimum threshold dashboard instantly."
            : "Manual entries and corrections update the gate register, campus occupancy and daily stats immediately."
        }
        contextLabel="Attendance"
        statusSummary={
          view === "students"
            ? "Daily student attendance by class register."
            : "Staff, faculty, security and worker movement records with manual-entry actions."
        }
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />

      <header className="space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">Attendance</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {view === "students"
              ? "Daily student attendance records"
              : "Staff, faculty, security and worker movement records — every IN and OUT"}
          </p>
        </div>
        <div
          className="flex w-full gap-1 rounded-xl border border-border bg-bg-surface p-1 sm:w-fit"
          role="group"
          aria-label="Attendance scope"
        >
          <button
            type="button"
            aria-pressed={view === "students"}
            onClick={() => setView("students")}
            className={cn(
              "min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-9 sm:flex-none",
              view === "students"
                ? "bg-action-primary text-white"
                : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
            )}
          >
            Students
          </button>
          <button
            type="button"
            aria-pressed={view === "workforce"}
            onClick={() => setView("workforce")}
            className={cn(
              "min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold transition-colors sm:min-h-9 sm:flex-none",
              view === "workforce"
                ? "bg-action-primary text-white"
                : "text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
            )}
          >
            Staff, Faculty &amp; Workers
          </button>
        </div>
      </header>

      {view === "workforce" ? (
        <WorkforceAttendancePanel />
      ) : (
        <>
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

          <section className="surface-card min-w-0 bg-bg-surface">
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
              onRowClick={(r) => handleRowClick(r)}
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
                      <InspectorButton variant="ghost" href="/admin/students">
                        View student directory
                      </InspectorButton>
                    </ActionRow>
                  ),
                },
              ],
            } : null}
            onClose={() => setActive(null)}
          />

          <CommandPivotDrawer target={pivot} onClose={() => setPivot(null)} />
        </>
      )}
    </div>
  );
}
