"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "./KpiCard";
import { ListSkeleton } from "./ListSkeleton";
import { WeekBar } from "./WeekBar";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { buildHodFacultyAttendanceInspection, type HodFacultyAttendanceRecord } from "@/lib/role-registers/hodInspections";
import {
  KVPairs,
  ActionRow,
  InspectorButton,
  type EntityInspection,
} from "@/components/shared/EntityInspector";
import { RefreshCcw } from "lucide-react";

function StatusBadge({ text, tone }: { text: string; tone?: "ok" | "warn" | "danger" | "neutral" }) {
  const cls: Record<string, string> = {
    ok: "bg-action-success/10 text-action-success border border-action-success/25",
    warn: "bg-action-warning/10 text-action-warning border border-action-warning/25",
    danger: "bg-action-danger/10 text-action-danger border border-action-danger/25",
    neutral: "bg-bg-elevated text-text-muted border border-border",
  };
  const t = tone ?? "neutral";
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls[t]}`}>
      {text}
    </span>
  );
}

/** Build an EntityInspection for a faculty attendance record (HOD view). */
function buildFacultyAttendanceInspection(r: AttendanceRecord): EntityInspection {
  const tone: "ok" | "warn" | "danger" | "neutral" =
    r.status === "PRESENT" || r.status === "INSIDE" ? "ok"
    : r.status === "ABSENT" ? "danger"
    : "warn";

  const sections: EntityInspection["sections"] = [
    {
      title: "Overview",
      content: (
        <KVPairs
          items={[
            { label: "Name", value: r.fullName },
            { label: "Designation", value: r.designation },
            { label: "Status", value: r.status },
            { label: "Punctuality", value: r.punctualityStatus ?? "—" },
            { label: "First in", value: r.firstInTime ?? "—" },
            { label: "Last out", value: r.lastOutTime ?? "—" },
            { label: "Hours today", value: r.totalHoursToday ?? "—" },
          ]}
        />
      ),
    },
    {
      title: "Actions",
      content: (
        <ActionRow>
          <InspectorButton href="/hod/faculty/attendance" variant="ghost">
            All records
          </InspectorButton>
        </ActionRow>
      ),
    },
  ];

  return {
    kind: "attendance",
    title: r.fullName,
    subtitle: r.designation,
    status: <StatusBadge text={r.status} tone={tone} />,
    sections,
    detailHref: "/hod/faculty/attendance",
    detailLabel: "All faculty attendance",
  };
}

interface AttendanceRecord {
  id: string;
  fullName: string;
  designation: string;
  status: string;
  firstInTime?: string | null;
  lastOutTime?: string | null;
  punctualityStatus?: string;
  totalHoursToday?: string;
}

interface FacultyAttendanceResponse {
  success: boolean;
  records?: AttendanceRecord[];
  summary?: {
    totalFaculty?: number;
    presentToday?: number;
    absentCount?: number;
    lateArrivals?: number;
  };
}

export function FacultyAttendanceView() {
  const { data, loading, error, refresh } = useApiResource<FacultyAttendanceResponse>("/api/faculty/attendance", {
    ttlMs: 30_000,
  });
  const { inspection, inspect, closeInspection } = useEntityInspector();

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="text-sm text-amber-800">Faculty attendance unavailable: {error}</p>
        <button
          onClick={() => void refresh()}
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:text-action-primary/80"
        >
          <RefreshCcw className="w-3 h-3" /> Retry
        </button>
      </div>
    );
  }

  const records = data?.records ?? [];
  const summary = data?.summary;
  const absentCount = summary?.absentCount ?? records.filter((r) => r.status === "ABSENT").length;
  const lateCount =
    summary?.lateArrivals ?? records.filter((r) => r.punctualityStatus === "LATE").length;
  const totalCount = summary?.totalFaculty ?? records.length;

  return (
    <div className="min-w-0 space-y-4">
      <WeekBar />
      <header>
        <h1 className="text-lg font-semibold text-text-primary">Faculty Attendance</h1>
        <p className="text-xs text-text-muted">
          Today&#39;s check-in status, punctuality, and exceptions
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard label="Absent Today" value={absentCount} tone={absentCount > 0 ? "danger" : "ok"} drilldown={{ label: "Faculty directory", href: "/hod/faculty/directory" }} />
        <KpiCard label="Late Arrivals" value={lateCount} tone={lateCount > 0 ? "warn" : "ok"} drilldown={{ label: "Faculty directory", href: "/hod/faculty/directory" }} />
        <KpiCard label="Total Faculty" value={totalCount} tone="neutral" drilldown={{ label: "Faculty directory", href: "/hod/faculty/directory" }} />
      </div>

      {loading && records.length === 0 ? (
        <ListSkeleton rows={5} />
      ) : records.length === 0 ? (
        <EmptyState
          title="No attendance records"
          description="Attendance data is currently empty or unavailable."
        />
      ) : (
        <>
          <ul className="space-y-2 md:hidden">
            {records.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => inspect(buildHodFacultyAttendanceInspection(r))}
                  aria-label={`Inspect attendance record for ${r.fullName}`}
                  className="surface-card flex min-h-11 w-full flex-col bg-bg-surface p-3 text-left transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text-primary">{r.fullName}</p>
                      <p className="truncate text-xs text-text-muted">{r.designation}</p>
                    </div>
                    <StatusBadge
                      text={r.status}
                      tone={
                        r.status === "PRESENT" || r.status === "INSIDE"
                          ? "ok"
                          : r.status === "ABSENT"
                            ? "danger"
                            : "warn"
                      }
                    />
                  </div>
                  <div className="mt-2 flex w-full items-center justify-between text-xs text-text-muted">
                    <span>First in: {r.firstInTime ?? "—"}</span>
                    {r.punctualityStatus === "LATE" && (
                      <span className="font-semibold text-action-warning">Late</span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="hidden md:block">
            <DataTable<AttendanceRecord>
              onRowClick={(r) => inspect(buildHodFacultyAttendanceInspection(r))}
              columns={[
                { header: "Name", accessor: (r) => r.fullName },
                { header: "Designation", accessor: (r) => r.designation },
                {
                  header: "Status",
                  accessor: (r) => (
                    <span
                      className={`text-xs font-semibold ${
                        r.status === "PRESENT" || r.status === "INSIDE"
                          ? "text-action-success"
                          : r.status === "ABSENT"
                          ? "text-action-danger"
                          : "text-action-warning"
                      }`}
                    >
                      {r.status}
                    </span>
                  ),
                },
                {
                  header: "Punctuality",
                  accessor: (r) => (
                    <span
                      className={
                        r.punctualityStatus === "LATE"
                          ? "font-medium text-action-warning"
                          : "text-text-muted"
                      }
                    >
                      {r.punctualityStatus ?? "—"}
                    </span>
                  ),
                },
                { header: "First In", accessor: (r) => r.firstInTime ?? "—" },
              ]}
              data={records}
              keyExtractor={(r) => r.id}
            />
          </div>
        </>
      )}

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
