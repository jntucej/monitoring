"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "../../_shared/ListSkeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { KpiCard } from "../../_shared/KpiCard";
import { Clock, FileText } from "lucide-react";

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

export default function ExamDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const { data, loading } = useApiResource<ExamExceptionsResponse>(
    "/api/exam/access-exceptions",
    { ttlMs: 30_000 }
  );

  const exceptions = Array.isArray(data?.data) ? data.data : [];
  const record = useMemo(
    () => exceptions.find((e) => String(e.id ?? e.ticket_number) === id) ?? null,
    [exceptions, id]
  );

  const isResolved =
    Boolean(record?.resolved) ||
    (record?.status ?? "").toUpperCase() === "RESOLVED";

  return (
    <div className="space-y-4">
      <PageHeader
        title="Examination Exception Detail"
        subtitle={record?.student_name ?? record?.candidate ?? record?.student?.name ?? `Case ${id}`}
      />
      <Link
        href="/principal/examinations"
        className="text-xs font-medium text-action-primary hover:underline"
      >
        ← All examination cases
      </Link>

      {loading && exceptions.length === 0 ? (
        <ListSkeleton rows={4} />
      ) : !record ? (
        <EmptyState
          title="Case not found"
          description="This exam exception is not in the current clearance queue."
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <KpiCard
              label="Status"
              value={isResolved ? "Resolved" : "Pending"}
              tone={isResolved ? "ok" : "warn"}
            />
            <KpiCard label="Ticket" value={record.ticket_number ?? record.roll ?? "—"} tone="neutral" />
            <KpiCard label="Hall" value={record.hall ?? "—"} tone="neutral" />
            <KpiCard
              label="Opened"
              value={
                record.created_at
                  ? new Date(record.created_at).toLocaleDateString()
                  : "—"
              }
              tone="neutral"
            />
          </div>

          <div className="surface-card p-4 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-action-primary" />
              <h2 className="text-sm font-semibold text-text-primary">Case details</h2>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <dt className="text-text-muted">Candidate</dt>
                <dd className="mt-0.5 text-text-primary">
                  {record.student_name ?? record.candidate ?? record.student?.name ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Roll / ticket</dt>
                <dd className="mt-0.5 font-mono text-text-primary">
                  {record.ticket_number ?? record.roll ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Reason</dt>
                <dd className="mt-0.5 text-text-primary">
                  {record.reason ?? record.description ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-text-muted">Severity</dt>
                <dd className="mt-0.5 text-text-primary">{record.severity ?? "—"}</dd>
              </div>
            </dl>
            <p className="text-[11px] text-text-muted flex items-center gap-1.5">
              <Clock className="size-3" />
              Status changes are performed by the Admin/Exam Branch; this page is read-only oversight.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
