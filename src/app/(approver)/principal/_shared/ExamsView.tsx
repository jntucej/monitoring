"use client";

import { useState } from "react";
import Link from "next/link";
import { useApiResource } from "@/hooks/useApiResource";
import { useRoleContext } from "@/hooks/useRoleContext";
import { EmptyState } from "@/components/shared/EmptyState";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { buildExamInspection } from "@/lib/principal/registerInspections";
import {
  buildExamCaseInspection,
  type ExamCaseRecord,
  type RoleGate,
} from "./entityInspectionModels";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "./KpiCard";
import { ListSkeleton } from "./ListSkeleton";
import { WeekBar } from "./WeekBar";
import { SmartTextRef } from "@/components/nav/SmartTextRef";
import { RoleExportButton } from "@/components/shared/RoleExportButton";
import { CalendarDays, FileText, Clock, Building } from "lucide-react";

interface ExamException {
  id?: string;
  ticket_number?: string;
  student_name?: string;
  candidate?: string;
  roll?: string;
  hall?: string;
  severity?: string;
  resolved?: boolean;
  student?: { name?: string };
  reason?: string;
  description?: string;
  status?: string;
  created_at?: string;
}

interface ExamExceptionsResponse {
  success?: boolean;
  data: ExamException[];
}

interface ExamTimetableConfig {
  exam_type: string;
  start_date: string | null;
  end_date: string | null;
  hall: string | null;
  time: string | null;
  status: string;
  subjects?: Array<{ code: string; name: string; date: string | null; time: string | null; hall: string | null }>;
}

interface TimetableResponse {
  success?: boolean;
  data: ExamTimetableConfig[];
}

export function ExamsView() {
  const { data, loading } = useApiResource<ExamExceptionsResponse>(
    "/api/exam/access-exceptions",
    { ttlMs: 30_000 }
  );
  const { data: timetableData } = useApiResource<TimetableResponse>(
    "/api/admin/exams/timetable?limit=20",
    { ttlMs: 120_000, enabled: true }
  );
  const timetable: ExamTimetableConfig[] = timetableData?.data ?? [];

  const role = useRoleContext();
  const gate: RoleGate = {
    isPrincipal: role.isPrincipal,
    isFaculty: role.isFaculty,
    role: role.role ?? null,
  };
  const [filter, setFilter] = useState<"all" | "pending" | "resolved">("all");
  const [mainInspection, setMainInspection] = useState<
    ReturnType<typeof buildExamCaseInspection> | null
  >(null);
  const inspectMain = (e: ExamException) => {
    const normalized: ExamCaseRecord = {
      id: e.id,
      ticket_number: e.ticket_number ?? e.roll ?? e.hall,
      student_name: e.student_name ?? e.candidate ?? e.student?.name,
      reason: e.reason ?? e.description,
      status: e.status ?? (e.resolved ? "RESOLVED" : "PENDING"),
      created_at: e.created_at,
    };
    setMainInspection(buildExamCaseInspection(normalized, gate));
  };

  const exceptions = Array.isArray(data?.data) ? data.data : [];
  const isResolved = (e: ExamException) =>
    Boolean(e.resolved) || (e.status ?? "").toUpperCase() === "RESOLVED";
  const pendingCount = exceptions.filter((e) => !isResolved(e)).length;
  const resolvedCount = exceptions.length - pendingCount;
  const visibleExceptions = exceptions.filter((e) => {
    if (filter === "pending") return !isResolved(e);
    if (filter === "resolved") return isResolved(e);
    return true;
  });
  const openInspector = (e: ExamException) => inspectMain(e);

  return (
    <div className="space-y-4">
      <WeekBar />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-text-primary">Examination Oversight</h1>
          <p className="text-xs text-text-muted">
            Exam clearance queues, attendance, and hall exceptions · click any case to inspect &amp; resolve
          </p>
        </div>
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="Exam exception filters">
          {[
            { key: "all" as const, label: "All", count: exceptions.length },
            { key: "pending" as const, label: "Pending", count: pendingCount },
            { key: "resolved" as const, label: "Resolved", count: resolvedCount },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === tab.key
                  ? "border-action-primary bg-action-primary/10 text-action-primary"
                  : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated"
              }`}
            >
              <span>{tab.label}</span>
              <span className="font-mono text-[11px] opacity-80">{tab.count}</span>
            </button>
          ))}
          <RoleExportButton
            resource="exam-clearances"
            filenamePrefix="principal-exam-clearances"
            rows={visibleExceptions}
            columns={[
              { key: "candidate", header: "Candidate", accessor: (r) => r.student_name ?? r.candidate ?? r.student?.name ?? "" },
              { key: "roll", header: "Roll / Ticket", accessor: (r) => r.ticket_number ?? r.roll ?? "" },
              { key: "hall", header: "Hall" },
              { key: "reason", header: "Reason", accessor: (r) => r.reason ?? r.description ?? "" },
              { key: "status", header: "Status", accessor: (r) => r.status ?? (isResolved(r) ? "RESOLVED" : "PENDING") },
            ]}
          />
        </nav>
      </header>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <KpiCard label="Total Clearances" value={exceptions.length} onClick={() => setFilter("all")} />
        <KpiCard label="Pending Action" value={pendingCount} tone={pendingCount > 0 ? "warn" : "ok"} onClick={() => setFilter("pending")} />
        <KpiCard
          label="Resolved"
          value={resolvedCount}
          tone="ok"
          onClick={() => setFilter("resolved")}
        />
      </div>

      {/* P17: Exam Timetable & Configuration */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <CalendarDays className="size-4 text-action-primary" />
            Exam Timetable &amp; Configuration
          </h2>
          <Link
            href="/admin/exams"
            className="text-xs font-medium text-action-primary hover:underline"
          >
            Configure in Admin &rarr;
          </Link>
        </div>
        <p className="text-xs text-text-muted">
          Timetables and schedules are configured by the Admin role via CSV import. They appear here automatically.
        </p>
        {timetable.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border p-4 text-center">
            <p className="text-xs text-text-muted">No exam timetable configured yet.</p>
            <p className="mt-1 text-[11px] text-text-muted">
              Ask the Admin to import the exam schedule from CSV. Once configured, dates, halls, and times will appear here.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-xs">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="py-2 pr-3 font-medium">Exam</th>
                  <th className="py-2 pr-3 font-medium">From</th>
                  <th className="py-2 pr-3 font-medium">To</th>
                  <th className="py-2 pr-3 font-medium">Hall</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {timetable.map((t, i) => (
                  <tr key={i} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3 font-medium text-text-primary">{t.exam_type}</td>
                    <td className="py-2 pr-3 tabular-nums text-text-secondary">
                      {t.start_date ? new Date(t.start_date).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-2 pr-3 tabular-nums text-text-secondary">
                      {t.end_date ? new Date(t.end_date).toLocaleDateString() : "—"}
                    </td>
                    <td className="py-2 pr-3 text-text-secondary">{t.hall ?? "—"}</td>
                    <td className="py-2 pr-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        t.status === "ACTIVE" ? "bg-emerald-500/15 text-emerald-600" : "bg-bg-elevated text-text-muted"
                      }`}>
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {timetable.some((t) => t.subjects?.length) && (
              <details className="mt-2">
                <summary className="cursor-pointer text-xs font-medium text-action-primary">Show subject-level detail</summary>
                <div className="mt-2 space-y-3">
                  {timetable.filter((t) => t.subjects?.length).map((t) => (
                    <div key={t.exam_type} className="rounded-lg border border-border p-3">
                      <p className="text-xs font-semibold text-text-primary">{t.exam_type}</p>
                      <table className="mt-2 w-full text-[11px]">
                        <thead>
                          <tr className="border-b border-border text-text-muted">
                            <th className="pb-1 pr-3 text-left font-medium">Code</th>
                            <th className="pb-1 pr-3 text-left font-medium">Subject</th>
                            <th className="pb-1 pr-3 text-left font-medium">Date</th>
                            <th className="pb-1 pr-3 text-left font-medium">Time</th>
                            <th className="pb-1 text-left font-medium">Hall</th>
                          </tr>
                        </thead>
                        <tbody>
                          {t.subjects!.map((s) => (
                            <tr key={s.code} className="border-b border-border last:border-0">
                              <td className="py-1 pr-3 font-mono text-text-secondary">{s.code}</td>
                              <td className="py-1 pr-3 text-text-primary">{s.name}</td>
                              <td className="py-1 pr-3 tabular-nums text-text-secondary">
                                {s.date ? new Date(s.date).toLocaleDateString() : "—"}
                              </td>
                              <td className="py-1 pr-3 text-text-secondary">{s.time ?? "—"}</td>
                              <td className="py-1 text-text-secondary">{s.hall ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </section>

      {loading && exceptions.length === 0 ? (
        <ListSkeleton rows={5} />
      ) : visibleExceptions.length === 0 ? (
        <EmptyState title="No exam exceptions" description="No hall clearance or exam exceptions match this filter." />
      ) : (
        <DataTable<ExamException>
          mobileLayout="cards"
          onRowClick={openInspector}
          columns={[
            {
              header: "Candidate",
              accessor: (r) => r.student_name ?? r.candidate ?? r.student?.name ?? "Candidate",
            },
            {
              header: "Roll / Hall",
              accessor: (r) => r.ticket_number ?? (r.roll ? `${r.roll}${r.hall ? ` · ${r.hall}` : ""}` : r.hall ?? "—"),
            },
            {
              header: "Reason",
              accessor: (r) => (
                <SmartTextRef text={r.reason ?? r.description ?? "Exam hall clearance"} currentPath="/principal/examinations" />
              ),
            },
            {
              header: "Status",
              accessor: (r) => (
                <span className="surface-card bg-action-primary/10 px-2 py-0.5 text-xs text-action-primary">
                  {r.status ?? (isResolved(r) ? "RESOLVED" : "PENDING")}
                </span>
              ),
            },
            {
              header: "Overview",
              accessor: (r) => (
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    openInspector(r);
                  }}
                  className="text-xs font-semibold text-action-primary hover:underline"
                >
                  Open &rarr;
                </button>
              ),
            },
          ]}
          data={visibleExceptions}
          keyExtractor={(r) => r.id ?? r.ticket_number ?? "exam-row"}
        />
      )}

      <EntityInspector inspection={mainInspection} onClose={() => setMainInspection(null)} />
    </div>
  );
}
