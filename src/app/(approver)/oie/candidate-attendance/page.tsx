"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

import { PageLoading, TableSkeleton } from "@/components/shared/LoadingStates";
import { useAuthStore } from "@/stores/authStore";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import Link from "next/link";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { buildOieCandidateAttendanceInspection } from "@/lib/role-registers/oieInspections";
import {
  ArrowRight,
  Users,
  AlertTriangle,
  Inbox,
} from "lucide-react";
import {
  KVPairs,
  ActionRow,
  InspectorButton,
  type EntityInspection,
} from "@/components/shared/EntityInspector";
import { cn } from "@/lib/utils";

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

/** Build an EntityInspection for a candidate attendance record. */
function buildCandidateAttendanceInspection(r: AttendanceRow): EntityInspection {
  const dirTone: "ok" | "warn" = r.direction === "IN" ? "ok" : "warn";

  const sections: EntityInspection["sections"] = [
    {
      title: "Overview",
      content: (
        <KVPairs
          items={[
            { label: "Candidate", value: r.candidate_name ?? "—" },
            { label: "Unique ID", value: r.candidate_unique_id ?? "—" },
            { label: "Roll", value: r.roll ?? "—" },
            { label: "Direction", value: r.direction },
            { label: "Date", value: r.date },
            { label: "Timestamp", value: new Date(r.timestamp_utc).toLocaleString() },
            { label: "Time in", value: r.time_in ?? "—" },
            { label: "Time out", value: r.time_out ?? "—" },
          ]}
        />
      ),
    },
    {
      title: "Actions",
      content: (
        <ActionRow>
          <InspectorButton href="/oie/candidate-attendance" variant="ghost">
            All records
          </InspectorButton>
        </ActionRow>
      ),
    },
  ];

  return {
    kind: "attendance",
    title: r.candidate_name ?? r.roll ?? "Unknown candidate",
    subtitle: `${r.direction} · ${r.date}`,
    status: <StatusBadge text={r.direction} tone={dirTone} />,
    sections,
    detailHref: "/oie/candidate-attendance",
    detailLabel: "All candidate attendance",
  };
}

interface AttendanceRow {
  id: string;
  person_id: string;
  date: string;
  time_in?: string | null;
  time_out?: string | null;
  status: string;
  direction: string;
  timestamp_utc: string;
  candidate_name?: string | null;
  candidate_unique_id?: string | null;
  roll?: string | null;
}

interface CandidateAttendanceResponse {
  success: boolean;
  data: AttendanceRow[];
  total?: number;
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="surface-card min-w-0 bg-bg-surface p-8 text-center">
      <div className="flex flex-col items-center gap-2">
        <Inbox className="size-5 text-text-muted" aria-hidden="true" />
        <p className="max-w-md text-sm text-text-muted">{message}</p>
      </div>
    </div>
  );
}

function ErrorBanner({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-action-warning/25 bg-action-warning/10 p-3 text-sm text-action-warning">
      <span className="flex min-w-0 items-center gap-2">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 break-words">{message}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-action-warning/25 bg-bg-surface px-3 text-xs font-semibold text-action-warning hover:bg-action-warning/10"
      >
        Retry
      </button>
    </div>
  );
}

function DirectionPill({ direction }: { direction: string }) {
  const isIn = direction === "IN";
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold",
        isIn
          ? "border-action-success/25 bg-action-success/10 text-action-success"
          : "border-action-warning/25 bg-action-warning/10 text-action-warning",
      )}
    >
      {direction}
    </span>
  );
}

function AttendanceTable({
  rows,
  onInspect,
}: {
  rows: AttendanceRow[];
  onInspect: (r: AttendanceRow) => void;
}) {
  if (rows.length === 0) {
    return (
      <EmptyState message="No candidate attendance records found. Records appear here as exam-day gate scans are logged." />
    );
  }
  const visible = rows.slice(0, 25);
  return (
    <>
      {/* Mobile cards */}
      <ul className="divide-y divide-border md:hidden">
        {visible.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onInspect(r)}
              aria-label={`Inspect attendance record for ${r.candidate_name || r.roll || "candidate"}`}
              className="flex min-h-11 w-full flex-col p-4 text-left hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text-primary">
                    {r.candidate_name || "—"}
                  </p>
                  <p className="font-mono text-xs text-text-muted">
                    {r.roll || "—"}
                    {r.candidate_unique_id ? ` · ${r.candidate_unique_id}` : ""}
                  </p>
                </div>
                <DirectionPill direction={r.direction} />
              </div>
              <div className="mt-2 flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
                <span className="tabular-nums">{r.date}</span>
                <span className="tabular-nums">{new Date(r.timestamp_utc).toLocaleString()}</span>
                <span>{r.status}</span>
              </div>
            </button>
          </li>
        ))}
      </ul>

      {/* Desktop table */}
      <div className="hidden min-w-0 overflow-x-auto md:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-text-muted">
              <th className="px-4 py-3 font-bold">Candidate</th>
              <th className="px-4 py-3 font-bold">Roll</th>
              <th className="px-4 py-3 font-bold">Direction</th>
              <th className="px-4 py-3 font-bold">Date</th>
              <th className="px-4 py-3 font-bold">Timestamp</th>
              <th className="px-4 py-3 font-bold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((r) => (
              <tr
                key={r.id}
                onClick={() => onInspect(r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onInspect(r);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`Inspect attendance record for ${r.candidate_name || r.roll || "candidate"}`}
                className="cursor-pointer transition-colors hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <td className="min-w-0 px-4 py-3 text-text-secondary">
                  {r.candidate_name || "—"}
                  {r.candidate_unique_id ? (
                    <span className="ml-2 text-xs text-text-muted">{r.candidate_unique_id}</span>
                  ) : null}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                  {r.roll || "—"}
                </td>
                <td className="px-4 py-3">
                  <DirectionPill direction={r.direction} />
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                  {r.date}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                  {new Date(r.timestamp_utc).toLocaleString()}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-text-muted">
                  {r.status}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function CandidateAttendanceInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "oie") as Role;
  const tier = getRoleTier(role);
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const {
    data,
    loading,
    error,
    refresh: refreshAttendance,
  } = useApiResource<CandidateAttendanceResponse>("/api/exam/candidate-attendance", {
    ttlMs: 30_000,
  });

  const refresh = useCallback(async () => {
    clearCache();
    await refreshAttendance();
  }, [refreshAttendance]);

  usePolling(refresh, { intervalMs: 30_000, enabled: !!user });

  const rows = Array.isArray(data?.data) ? data.data : [];

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 overflow-x-hidden px-4 py-5 sm:px-6 sm:py-6">
      <Link
        href="/oie"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-text-muted transition-colors hover:text-text-secondary"
      >
        <ArrowRight className="size-4 rotate-180" aria-hidden="true" /> Back to Overview
      </Link>

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-text-primary sm:text-2xl">Candidate Attendance</h1>
          <p className="mt-1 text-sm text-text-muted">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Officer In-Charge of Examinations"
        purpose="Monitor live hall attendance, candidate check-ins, and invigilator rosters."
        why="Monitoring hall check-ins in real time detects absenteeism patterns and ensures examination session integrity."
        contextLabel="Candidate Attendance"
        statusTone="info"
        statusPill={`${rows.length} candidates`}
        statusSummary={`Tracking ${rows.length} candidate check-in records and hall presence.`}
        primaryAction={{ label: "Day Access", href: "/oie/examination-day-access" }}
        secondaryActions={[
          { label: "OIE Overview", href: "/oie" },
          { label: "Exceptions", href: "/oie/access-exceptions" },
        ]}
      />

      {error && (
        <ErrorBanner
          message={`Candidate attendance data failed to load: ${error}`}
          onRetry={() => void refreshAttendance()}
        />
      )}

      <WidgetBoundary title="Candidate Attendance">
        <div className="surface-card min-w-0 overflow-hidden bg-bg-surface">
          <div className="flex min-w-0 items-center gap-2 border-b border-border px-4 py-3">
            <Users className="size-4 shrink-0 text-action-success" aria-hidden="true" />
            <span className="truncate text-sm font-semibold text-text-primary">
              Recent Exam Candidate Gate Records
            </span>
            {rows.length > 0 && (
              <span className="ml-auto shrink-0 text-xs text-text-muted">
                {rows.length} records
              </span>
            )}
          </div>
          {loading ? (
            <div className="p-4">
              <TableSkeleton rows={5} />
            </div>
          ) : (
            <AttendanceTable rows={rows} onInspect={(r) => inspect(buildOieCandidateAttendanceInspection(r))} />
          )}
          <div className="border-t border-border px-4 py-3 text-xs text-text-muted">
            Records are read-only. Marks, grades, and confidential results are not exposed at
            this tier.
          </div>
        </div>
      </WidgetBoundary>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
export default function CandidateAttendancePage() {
  return (
    <AuthGuard allowedRoles={['oie', 'exam_branch', 'exam_superintendent', 'vice_principal', 'principal', 'admin', 'sysadmin']}>
      <Suspense fallback={<PageLoading />}>
        <CandidateAttendanceInner />
      </Suspense>
      <DrillDownNav links={[
        { href: "/oie", label: "Approvals" },
        { href: "/oie/examination-day-access", label: "Exam Day Access" },
        { href: "/oie/queue/pending", label: "Pending Queue" },
      ]} />
    </AuthGuard>
  );
}
