"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "./KpiCard";
import { ListSkeleton } from "./ListSkeleton";
import { WeekBar } from "./WeekBar";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { buildStudentDirectoryInspection } from "@/lib/role-registers/studentDirectoryInspection";
import {
  AttendanceKanbanBoard,
  type AttendanceStudentRow,
  type AttendanceKanbanKpis,
} from "@/components/faculty/AttendanceKanbanBoard";
import {
  Users,
  LayoutList,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  XCircle,
  AlertTriangle,
} from "lucide-react";

type TodayStatus = "present" | "absent" | "late" | "none";
type RiskLevel = "ok" | "warn" | "critical";

interface StudentRow {
  id: string;
  name: string;
  roll?: string;
  uniqueId?: string;
  department?: string;
  year?: number;
  section?: string;
  hostelBlock?: string | null;
  roomNumber?: string | null;
  present: number;
  absent: number;
  late: number;
  totalClasses: number;
  attendanceRate: number | null;
  todayStatus: TodayStatus;
  riskLevel: RiskLevel;
}

interface Summary {
  total: number;
  present: number;
  absent: number;
  late: number;
  notMarked: number;
  atRisk: number;
  averageRate: number | null;
}

interface StudentsResponse {
  success: boolean;
  data: { students: StudentRow[]; summary: Summary };
}

interface ClassRow {
  id: string;
  year: number;
  section: string;
  name: string | null;
  classTeacherId?: string | null;
  teacherName?: string | null;
}

interface ClassesResponse {
  success: boolean;
  data: ClassRow[];
}

const TODAY_META: Record<
  TodayStatus,
  { label: string; cls: string; icon: React.ReactNode }
> = {
  present: {
    label: "Present",
    cls: "bg-emerald-500/10 text-action-success border border-emerald-500/20",
    icon: <CheckCircle2 className="h-3 w-3" />,
  },
  absent: {
    label: "Absent",
    cls: "bg-rose-500/10 text-action-danger border border-rose-500/20",
    icon: <XCircle className="h-3 w-3" />,
  },
  late: {
    label: "Delayed",
    cls: "bg-amber-500/10 text-action-warning border border-amber-500/20",
    icon: <AlertTriangle className="h-3 w-3" />,
  },
  none: {
    label: "Not marked",
    cls: "bg-bg-elevated text-text-muted border border-border",
    icon: <CalendarDays className="h-3 w-3" />,
  },
};

function TodayBadge({ status }: { status: TodayStatus }) {
  const meta = TODAY_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${meta.cls}`}
    >
      {meta.icon}
      {meta.label}
    </span>
  );
}

function RiskBadge({ risk }: { risk: RiskLevel }) {
  if (risk === "critical")
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-rose-500/10 text-action-danger">
        At risk
      </span>
    );
  if (risk === "warn")
    return (
      <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-amber-500/10 text-action-warning">
        Watch
      </span>
    );
  return (
    <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-action-success">
      On track
    </span>
  );
}

export function StudentDirectoryView() {
  const { data, loading } = useApiResource<StudentsResponse>("/api/hod/students/attendance", {
    ttlMs: 30_000,
  });
  const { data: classesData } = useApiResource<ClassesResponse>("/api/classes", {
    ttlMs: 60_000,
  });
  const { inspection, inspect, closeInspection } = useEntityInspector();
  const [viewMode, setViewMode] = useState<"kanban" | "table">("kanban");
  const [selectedClassId, setSelectedClassId] = useState<string>("all");

  const students = useMemo(
    () => (Array.isArray(data?.data?.students) ? data.data.students : []),
    [data],
  );
  const classes = useMemo(
    () => (Array.isArray(classesData?.data) ? classesData.data : []),
    [classesData],
  );

  const selectedClass = classes.find((c) => c.id === selectedClassId) ?? null;

  const filteredStudents = useMemo(() => {
    if (!selectedClass) return students;
    return students.filter(
      (s) => s.year === selectedClass.year && s.section === selectedClass.section,
    );
  }, [students, selectedClass]);

  // Summary for the *visible* rows (dept-wide when "All Classes", class-scoped
  // when a class filter is active) so KPIs never disagree with the roster.
  const viewSummary = useMemo<Summary>(() => {
    const rated = filteredStudents.filter((s) => s.attendanceRate != null);
    return {
      total: filteredStudents.length,
      present: filteredStudents.filter((s) => s.todayStatus === "present").length,
      absent: filteredStudents.filter((s) => s.todayStatus === "absent").length,
      late: filteredStudents.filter((s) => s.todayStatus === "late").length,
      notMarked: filteredStudents.filter((s) => s.todayStatus === "none").length,
      atRisk: filteredStudents.filter((s) => s.riskLevel !== "ok").length,
      averageRate:
        rated.length > 0
          ? Number(
              (rated.reduce((acc, s) => acc + (s.attendanceRate ?? 0), 0) / rated.length).toFixed(1),
            )
          : null,
    };
  }, [filteredStudents]);

  const hostelCount = filteredStudents.filter((s) => !!s.hostelBlock).length;
  const dayScholarCount = filteredStudents.length - hostelCount;

  const openInspector = (s: StudentRow) =>
    inspect(
      buildStudentDirectoryInspection(
        {
          ...s,
          hostelBlock: s.hostelBlock ?? undefined,
          roomNumber: s.roomNumber ?? undefined,
        },
        true,
      ),
    );

  const classFilterOptions = [
    { id: "all", label: "All Classes" },
    ...classes.map((c) => ({ id: c.id, label: `Y${c.year} · ${c.section}` })),
  ];

  // Map REAL attendance outcomes onto the Kanban's status buckets.
  const kanbanRows: AttendanceStudentRow[] = filteredStudents.map((s) => ({
    id: s.id,
    name: s.name,
    roll: s.roll ?? s.uniqueId,
    uniqueId: s.uniqueId,
    status:
      s.todayStatus === "present"
        ? "present"
        : s.todayStatus === "absent"
          ? "absent"
          : s.todayStatus === "late"
            ? "delayed"
            : "unmarked",
    department: s.department,
    year: s.year,
    section: s.section,
    attendanceRate: s.attendanceRate,
  }));

  const kpis: AttendanceKanbanKpis = {
    total: kanbanRows.length,
    present: kanbanRows.filter((r) => r.status === "present").length,
    absent: kanbanRows.filter((r) => r.status === "absent").length,
    delayed: kanbanRows.filter((r) => r.status === "delayed").length,
    unmarked: kanbanRows.filter((r) => r.status === "unmarked").length,
  };

  return (
    <div className="space-y-4">
      <WeekBar />
      <header>
        <h1 className="text-lg font-semibold text-text-primary">Student Directory</h1>
        <p className="text-xs text-text-muted">
          Department roster with live attendance — today&apos;s status and 30-day rate for every student.
        </p>
      </header>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-1 min-w-[260px]">
          <KpiCard
            label="Total Students"
            value={viewSummary.total ?? students.length}
            tone="neutral"
            drilldown={{ label: "Department reports", href: "/hod/reports" }}
          />
          <KpiCard
            label="Present Today"
            value={viewSummary.present ?? 0}
            tone="ok"
            drilldown={{ label: "Attendance & performance", href: "/hod/attendance" }}
          />
          <KpiCard
            label="Absent Today"
            value={viewSummary.absent ?? 0}
            tone="warn"
            drilldown={{ label: "Attendance & performance", href: "/hod/attendance" }}
          />
          <KpiCard
            label="At Risk (<75%)"
            value={viewSummary.atRisk ?? 0}
            tone="danger"
            drilldown={{ label: "Exam eligibility", href: "/hod/eligibility" }}
          />
        </div>
        <div className="flex items-center gap-1.5 bg-bg-surface p-1 rounded-xl border border-border shrink-0 self-start">
          <button
            type="button"
            onClick={() => setViewMode("kanban")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              viewMode === "kanban"
                ? "bg-text-primary text-bg-base shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Kanban Board</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              viewMode === "table"
                ? "bg-text-primary text-bg-base shadow-sm"
                : "text-text-muted hover:text-text-primary"
            }`}
          >
            <LayoutList className="w-3.5 h-3.5" />
            <span>Roster Table</span>
          </button>
        </div>
      </div>

      {selectedClass && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-3 py-2">
          <div className="text-xs text-text-secondary">
            <span className="font-semibold text-text-primary">
              {selectedClass.name ?? `Year ${selectedClass.year} · Section ${selectedClass.section}`}
            </span>
            {selectedClass.teacherName ? ` · ${selectedClass.teacherName}` : ""}
            {` · ${viewSummary.total} students · avg ${viewSummary.averageRate ?? "—"}%`}
          </div>
          <Link
            href={`/hod/classes/${encodeURIComponent(selectedClass.id)}/attendance`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
          >
            Open class attendance overview <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      {loading && students.length === 0 ? (
        <ListSkeleton rows={6} />
      ) : students.length === 0 ? (
        <EmptyState
          title="No students found"
          description="No students in your department roster."
        />
      ) : viewMode === "kanban" ? (
        <AttendanceKanbanBoard
          rows={kanbanRows}
          kpis={kpis}
          classes={classFilterOptions}
          selectedClassId={selectedClassId}
          onSelectClass={setSelectedClassId}
          onInspect={(student) => {
            const found = students.find((s) => s.id === student.id);
            if (found) openInspector(found);
          }}
        />
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {filteredStudents.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => openInspector(s)}
                  aria-label={`Inspect student: ${s.name}`}
                  className="surface-card block w-full bg-bg-surface p-3 text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{s.name}</p>
                      <p className="font-mono text-xs text-text-muted">
                        {s.roll ?? s.uniqueId ?? "—"}
                      </p>
                    </div>
                    <TodayBadge status={s.todayStatus} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-text-muted">
                    <span>
                      {s.year != null ? `Y${s.year}` : "—"} / {s.section ?? "—"}
                    </span>
                    <span className="font-semibold text-text-primary">
                      {s.attendanceRate != null ? `${s.attendanceRate}%` : "—"}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden md:block">
            <DataTable<StudentRow>
              onRowClick={openInspector}
              columns={[
                { header: "Name", accessor: (r) => r.name },
                {
                  header: "Roll / ID",
                  accessor: (r) => (
                    <span className="font-mono text-xs text-text-secondary">
                      {r.roll ?? r.uniqueId ?? "—"}
                    </span>
                  ),
                },
                {
                  header: "Year / Section",
                  accessor: (r) =>
                    r.year != null || r.section ? `Y${r.year ?? "—"} / ${r.section ?? "—"}` : "—",
                },
                { header: "Today", accessor: (r) => <TodayBadge status={r.todayStatus} /> },
                {
                  header: "30-day rate",
                  accessor: (r) => (
                    <span
                      className={`font-semibold ${
                        r.attendanceRate != null && r.attendanceRate < 75
                          ? "text-action-danger"
                          : "text-action-success"
                      }`}
                    >
                      {r.attendanceRate != null ? `${r.attendanceRate}%` : "—"}
                    </span>
                  ),
                },
                { header: "Risk", accessor: (r) => <RiskBadge risk={r.riskLevel} /> },
                {
                  header: "Profile",
                  accessor: (r) => (
                    <Link
                      href={`/hod/students/${encodeURIComponent(r.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
                    >
                      Open <ArrowRight className="h-3 w-3" />
                    </Link>
                  ),
                },
              ]}
              data={filteredStudents}
              keyExtractor={(r) => r.id}
            />
          </div>
        </>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs text-text-muted">Hostellers</div>
          <div className="text-lg font-bold">{hostelCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs text-text-muted">Day Scholars</div>
          <div className="text-lg font-bold">{dayScholarCount}</div>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs text-text-muted">Not marked today</div>
          <div className="text-lg font-bold">{viewSummary.notMarked ?? 0}</div>
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-3">
          <div className="text-xs text-text-muted">Dept. 30-day avg</div>
          <div className="text-lg font-bold">
            {viewSummary.averageRate != null ? `${viewSummary.averageRate}%` : "—"}
          </div>
        </div>
      </div>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
