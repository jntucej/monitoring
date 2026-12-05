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
interface Row {
  roll: string;
  name: string;
  department: string;
  timeIn: string | null;
  timeOut: string | null;
  status: "present" | "absent" | "late";
  lastTimestamp: string | null;
}

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminAttendancePage() {
const api = useApi();

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [active, setActive] = useState<Row | null>(null);
  const [pivot, setPivot] = useState<CommandPivotTarget | null>(null);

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
        console.error("Failed to load attendance data:", err);
        if (!cancelled) setError(errMsg(err) || "Failed to load attendance data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [date]);

  const stats = {
    present: rows.filter((r) => r.status === "present").length,
    late: rows.filter((r) => r.status === "late").length,
    absent: rows.filter((r) => r.status === "absent").length,
  };

  return (
    
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor attendance for campus operations."
        why="Changes here update students' attendance % and the 75% minimum threshold dashboard instantly."
        contextLabel="Attendance"
        statusSummary="Review current attendance state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <p className="text-2xl font-bold">Attendance</p>
          <p className="text-text-muted">Daily student attendance records</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="surface-card px-3 py-1.5 min-h-11 bg-bg-surface text-sm"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card bg-bg-surface p-4 text-center">
          <p className="text-2xl font-bold text-action-success">{stats.present}</p>
          <p className="text-xs text-text-muted">Present</p>
        </div>
        <div className="surface-card bg-bg-surface p-4 text-center">
          <p className="text-2xl font-bold text-action-warning">{stats.late}</p>
          <p className="text-xs text-text-muted">Late</p>
        </div>
        <div className="surface-card bg-bg-surface p-4 text-center">
          <p className="text-2xl font-bold text-action-danger">{stats.absent}</p>
          <p className="text-xs text-text-muted">Absent</p>
        </div>
      </div>

      <div className="bg-bg-surface rounded-xl border border-border">
        <div className="surface-card p-4 flex items-center justify-between">
          <h3 className="font-semibold flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-action-primary" />
            {new Date(date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
          </h3>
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
          { header: "Status", accessor: (r) => (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
              r.status === "present" ? "bg-emerald-500/10 text-action-success" :
              r.status === "absent" ? "bg-rose-500/10 text-action-danger" :
              "bg-amber-500/10 text-action-warning"
            }`}>
              {r.status === "present" ? <CheckCircle2 className="w-3.5 h-3.5" /> :
               r.status === "absent" ? <XCircle className="w-3.5 h-3.5" /> :
               <Clock className="w-3.5 h-3.5" />}
              <span className="capitalize">{r.status}</span>
            </span>
          ) },
          { header: "Time In", accessor: (r) => fmtTime(r.timeIn), className: "text-text-muted" },
          { header: "Time Out", accessor: (r) => fmtTime(r.timeOut), className: "text-text-muted" },
        ]}
        data={rows}
        loading={loading}
        error={error}
        emptyMessage="No attendance records for this date."
        keyExtractor={(r) => r.roll}
      />
      </div>

      <EntityInspector
        inspection={active ? {
          kind: "attendance",
          title: active.name,
          subtitle: active.roll,
          status: (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium capitalize ${
                active.status === "present"
                  ? "bg-emerald-500/10 text-action-success"
                  : active.status === "absent"
                  ? "bg-rose-500/10 text-action-danger"
                  : "bg-amber-500/10 text-action-warning"
              }`}
            >
              {active.status}
            </span>
          ),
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
                  <InspectorButton
                    variant="ghost"
                    href="/admin/students"
                  >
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
      </div>
    
    

  );
}
