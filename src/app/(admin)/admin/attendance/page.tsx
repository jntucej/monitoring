// src/app/(admin)/admin/attendance/page.tsx
"use client";

/**
 * Unified Attendance module — six views over one shared selected date:
 *
 *   Overview  — dashboard totals (all member types, one day)
 *   Monthly   — HeroUI monthly calendar + day indicators
 *   Roster    — daily roster table (TanStack engine, HeroUI rendering)
 *   Activity  — historical heatmap (member or campus)
 *   Individual— per-member history + activity
 *   Workforce — the existing staff/faculty/security/worker movement ledger
 *
 * The selected date is owned here and passed down to every view; changing it
 * re-runs the matching data queries so no view ever holds a stale, separate
 * attendance state.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  Loader2,
  LayoutDashboard,
  List,
  TrendingUp,
  Users,
} from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import {
  EntityInspector,
  KVPairs,
  ActionRow,
  InspectorButton,
} from "@/components/shared/EntityInspector";
import { WorkforceAttendancePanel } from "@/components/admin/WorkforceAttendancePanel";
import { MonthlyCalendarView } from "@/components/admin/attendance/MonthlyCalendarView";
import { RosterTableView, StatusPill } from "@/components/admin/attendance/RosterTableView";
import { ActivityCalendarView } from "@/components/admin/attendance/ActivityCalendarView";
import { MemberDetailView } from "@/components/admin/attendance/MemberDetailView";
import { Tabs } from "@/components/ui/tabs";
import { fetchAttendanceSummary, fetchAttendanceRoster } from "@/lib/attendance/api";
import type {
  RosterRow,
  SummaryResponse,
} from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

type ViewKey = "overview" | "monthly" | "roster" | "activity" | "individual" | "workforce";

const TABS: Array<{ key: ViewKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "monthly", label: "Monthly", icon: CalendarDays },
  { key: "roster", label: "Roster", icon: List },
  { key: "activity", label: "Activity", icon: TrendingUp },
  { key: "individual", label: "Individual", icon: Users },
  { key: "workforce", label: "Workforce", icon: BarChart3 },
];

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export default function AdminAttendancePage() {
  const [view, setView] = useState<ViewKey>("overview");
  const [date, setDate] = useState(() => {
    const d = new Date();
    const tzOffset = d.getTimezoneOffset() * 60_000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  });
  const [activeMember, setActiveMember] = useState<RosterRow | null>(null);

  const openMember = useCallback((row: RosterRow) => {
    setActiveMember(row);
    setView("individual");
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor attendance for all campus members — students, faculty, staff, security and workers."
        why="Calendar selection drives every view; corrections and manual entries keep the gate register, occupancy and daily stats in sync."
        contextLabel="Attendance"
        statusSummary="Unified attendance across students, faculty, staff, security and workers."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />

      <header className="space-y-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">Attendance</h1>
          <p className="mt-1 text-sm text-text-secondary">
            Students, faculty, staff, security and workers — one shared date, six views.
          </p>
        </div>
        <Tabs value={view} onValueChange={(v) => setView(v as ViewKey)}>
          <Tabs.List>
            {TABS.map(({ key, label, icon: Icon }) => (
              <Tabs.Tab key={key} value={key}>
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
        {view !== "workforce" && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-text-muted">
              {new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
                weekday: "long",
                day: "2-digit",
                month: "long",
                year: "numeric",
                timeZone: "Asia/Kolkata",
              })}
            </p>
            <input
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
              aria-label="Attendance date"
              className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-auto sm:min-h-9"
            />
          </div>
        )}
      </header>

      <Tabs.Panel value="overview">
        <OverviewPane date={date} onPickMember={openMember} />
      </Tabs.Panel>
      <Tabs.Panel value="monthly">
        <MonthlyCalendarView selectedDate={date} onSelectDate={setDate} />
      </Tabs.Panel>
      <Tabs.Panel value="roster">
        <section className="surface-card min-w-0 bg-bg-surface p-4">
          <RosterTableView date={date} onOpenMember={openMember} />
        </section>
      </Tabs.Panel>
      <Tabs.Panel value="activity">
        <section className="surface-card min-w-0 bg-bg-surface p-4">
          <ActivityCalendarView onSelectDate={setDate} />
        </section>
      </Tabs.Panel>
      <Tabs.Panel value="individual">
        <section className="surface-card min-w-0 bg-bg-surface p-4">
          {activeMember ? (
            <MemberDetailView memberId={activeMember.memberId} selectedDate={date} onSelectDate={setDate} />
          ) : (
            <p className="text-sm text-text-muted">
              Select a member from the Roster view to see their individual attendance history.
            </p>
          )}
        </section>
      </Tabs.Panel>
      <Tabs.Panel value="workforce">
        <WorkforceAttendancePanel />
      </Tabs.Panel>

      <EntityInspector
        inspection={
          activeMember
            ? {
                kind: "attendance",
                title: activeMember.name,
                subtitle: activeMember.identifier,
                status: <StatusPill status={activeMember.status} />,
                sections: [
                  {
                    title: "Overview",
                    content: (
                      <KVPairs
                        items={[
                          {
                            label: "Identifier",
                            value: <span className="font-mono text-xs">{activeMember.identifier}</span>,
                          },
                          { label: "Type", value: activeMember.memberType },
                          { label: "Department", value: activeMember.department || "—" },
                          { label: "Section / Designation", value: activeMember.sectionOrDesignation || "—" },
                          { label: "First in", value: fmtTime(activeMember.firstIn) },
                          { label: "Last out", value: fmtTime(activeMember.lastOut) },
                          {
                            label: "Source",
                            value: activeMember.source === "rfid" ? "RFID" : activeMember.source === "manual" ? "Manual" : activeMember.source,
                          },
                        ]}
                      />
                    ),
                  },
                  {
                    title: "Context",
                    content: (
                      <p className="text-xs text-text-muted">
                        Daily attendance record for {date} — open the Individual view for the full history.
                      </p>
                    ),
                  },
                  {
                    title: "Actions",
                    content: (
                      <ActionRow>
                        <InspectorButton
                          variant="ghost"
                          onClick={() => {
                            setView("individual");
                            setActiveMember(null);
                          }}
                        >
                          View individual history
                        </InspectorButton>
                        <InspectorButton variant="ghost" href="/admin/students">
                          Student directory
                        </InspectorButton>
                        <InspectorButton variant="ghost" href="/admin/gates">
                          Gate overview
                        </InspectorButton>
                      </ActionRow>
                    ),
                  },
                ],
              }
            : null
        }
        onClose={() => setActiveMember(null)}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Overview pane
// ---------------------------------------------------------------------------

function OverviewPane({ date, onPickMember }: { date: string; onPickMember: (row: RosterRow) => void }) {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [roster, setRoster] = useState<RosterRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchAttendanceSummary({ date }), fetchAttendanceRoster({ date, limit: 8 })]).then(
      ([sum, ros]) => {
        if (cancelled) return;
        setSummary(sum);
        setRoster(ros?.rows ?? []);
        setLoading(false);
        if (!sum && !ros) setError("Failed to load attendance summary");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [date]);

  const totals = useMemo(
    () =>
      summary?.totals ?? { present: 0, absent: 0, late: 0, excused: 0, pending: 0, total: 0 },
    [summary],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-text-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading overview…
      </div>
    );
  }
  if (error) return <div className="p-10 text-center text-sm text-action-danger">{error}</div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
          <p className="text-2xl font-bold tabular-nums text-action-success">{totals.present}</p>
          <p className="text-xs text-text-muted">Present</p>
        </div>
        <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
          <p className="text-2xl font-bold tabular-nums text-action-danger">{totals.absent}</p>
          <p className="text-xs text-text-muted">Absent</p>
        </div>
        <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
          <p className="text-2xl font-bold tabular-nums text-action-warning">{totals.late}</p>
          <p className="text-xs text-text-muted">Late</p>
        </div>
        <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
          <p className="text-2xl font-bold tabular-nums text-action-info">{totals.excused}</p>
          <p className="text-xs text-text-muted">Excused</p>
        </div>
        <div className="surface-card min-w-0 bg-bg-surface p-3 text-center sm:p-4">
          <p className="text-2xl font-bold tabular-nums text-text-primary">{totals.pending}</p>
          <p className="text-xs text-text-muted">Pending</p>
        </div>
      </div>

      {Object.keys(summary?.byType ?? {}).length > 0 && (
        <div className="surface-card bg-bg-surface p-4">
          <h2 className="mb-3 text-sm font-semibold text-text-primary">By member type</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Object.entries(summary!.byType).map(([type, s]) => (
              <div key={type} className="rounded-lg border border-border bg-bg-elevated p-3">
                <p className="text-xs font-semibold text-text-secondary">{type}</p>
                <p className="mt-1 text-lg font-bold tabular-nums text-text-primary">{s.total}</p>
                <p className="text-[11px] text-text-muted">
                  {s.present} present · {s.absent} absent · {s.late} late
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="surface-card bg-bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-text-primary">Roster preview</h2>
          <span className="text-xs text-text-muted">{roster.length} of {summary?.totals.total ?? 0} members</span>
        </div>
        <ul className="divide-y divide-border">
          {roster.map((r) => (
            <li key={r.memberId}>
              <button
                type="button"
                onClick={() => onPickMember(r)}
                className={cn(
                  "flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-elevated/50",
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-text-primary">{r.name}</span>
                  <span className="block text-xs text-text-muted">
                    {r.identifier} · {r.memberType}
                  </span>
                </span>
                <StatusPill status={r.status} />
              </button>
            </li>
          ))}
          {roster.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-text-muted">No attendance records for this date.</li>
          )}
        </ul>
      </div>
    </div>
  );
}
