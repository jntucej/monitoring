"use client";

import { useParams } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ScrollText, Users, CheckCircle2, XCircle } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

/**
 * /admin/circulars/[id] — read-only drill-down for one circular.
 * Real record from GET /api/circulars/[id] (joined to real requester /
 * approver names). Approve/reject/relay actions live on the pipeline page
 * and the /api/circulars/[id]/decide|relay sub-routes, so this view does
 * not shadow the workflow.
 */

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  pending_vp: "Pending VP",
  pending_principal: "Pending Principal",
  approved: "Approved",
  rejected: "Rejected",
  published: "Published",
};

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <div className="text-sm text-text-primary mt-0.5">{children}</div>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const [row, setRow] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/circulars/${encodeURIComponent(id)}`, { headers: getAuthHeaders() })
      .then(async (r) => {
        const body = await r.json().catch(() => null);
        if (!alive) return;
        if (r.ok && body?.success && body.data?.circular) setRow(body.data.circular);
        else setError(body?.error?.message ?? `HTTP ${r.status}`);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Failed to load"));
    return () => { alive = false; };
  }, [id]);

  if (error) return <p className="text-sm text-action-danger">Not found or unavailable: {error}</p>;
  if (!row) return <p className="text-sm text-text-muted">Loading circular…</p>;

  const status = String(row.status ?? "draft");
  const circularNo = row.circular_no ? String(row.circular_no) : null;
  const summary = row.summary ? String(row.summary) : null;
  const issuedBy = String(row.issued_by ?? "—");
  const effectiveDate = row.effective_date ? new Date(String(row.effective_date)).toLocaleDateString("en-IN") : "—";
  const deadline = row.deadline ? new Date(String(row.deadline)).toLocaleDateString("en-IN") : "—";
  const requestedBy = String(row.requested_by_name ?? row.requested_by_role ?? "—");
  const approvedBy = row.approved_by_name ? String(row.approved_by_name) : null;
  const actionRequired = row.action_required === true;
  const rejectionReason = row.rejection_reason ? String(row.rejection_reason) : null;
  const targets = (row.classified_targets ?? {}) as Record<string, unknown>;
  const roleTargets = (targets.roles as string[] | undefined) ?? [];
  const deptTargets = (targets.departments as string[] | undefined) ?? [];
  const blockTargets = (targets.hostel_blocks as string[] | undefined) ?? [];
  const personaTargets = (targets.personas as string[] | undefined) ?? [];
  const allTargets = [...roleTargets, ...deptTargets, ...blockTargets, ...personaTargets];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/admin/circulars" className="action-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-text-secondary hover:bg-bg-elevated">
          <ArrowLeft className="size-3.5" /> Back to circulars
        </Link>
        <Link href="/admin/circulars" className="action-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-action-primary hover:bg-bg-elevated">
          Open in pipeline &rarr;
        </Link>
      </div>

      <div className="surface-card bg-bg-surface p-4 space-y-3">
        <div className="flex items-start gap-3">
          <ScrollText className="size-5 text-action-primary shrink-0 mt-0.5" />
          <div className="min-w-0">
            <h2 className="text-base font-bold text-text-primary break-words">{String(row.title ?? "Untitled circular")}</h2>
            {circularNo && <p className="text-xs text-text-muted font-mono">{circularNo}</p>}
          </div>
          <span className={`ml-auto shrink-0 rounded px-2 py-0.5 text-xs font-semibold uppercase ${
            status === "rejected" ? "bg-rose-500/10 text-action-danger"
              : status === "approved" || status === "published" ? "bg-emerald-500/10 text-action-success"
              : "bg-amber-500/10 text-amber-600"
          }`}>
            {STATUS_LABEL[status] ?? status}
          </span>
        </div>

        {summary && <p className="text-sm text-text-secondary whitespace-pre-wrap break-words">{summary}</p>}

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 border-t border-border pt-3">
          <Field label="Issued by">{issuedBy}</Field>
          <Field label="Effective">{effectiveDate}</Field>
          <Field label="Deadline">{deadline}</Field>
          <Field label="Requested by">{requestedBy}</Field>
          <Field label="Approved by">{approvedBy ?? "—"}</Field>
          <Field label="Action required">
            {actionRequired ? "Yes" : "No"}
          </Field>
        </div>

        {rejectionReason && (
          <div className="flex items-start gap-2 rounded-lg bg-rose-500/10 p-2.5 text-xs text-action-danger">
            <XCircle className="size-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Rejected</p>
              <p>{rejectionReason}</p>
            </div>
          </div>
        )}

        {allTargets.length > 0 && (
          <div className="border-t border-border pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted mb-1.5 flex items-center gap-1.5">
              <Users className="size-3.5" /> Classified audience
            </p>
            <div className="flex flex-wrap gap-1.5">
              {allTargets.map((t, i) => (
                <span key={`${t}-${i}`} className="rounded bg-bg-elevated px-2 py-0.5 text-xs text-text-secondary">{t}</span>
              ))}
            </div>
          </div>
        )}

        {approvedBy && (
          <p className="flex items-center gap-1.5 text-xs text-action-success">
            <CheckCircle2 className="size-3.5" /> Approved by {approvedBy}
          </p>
        )}
      </div>
    </div>
  );
}

export default function AdminCircularDetailPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <WidgetBoundary title="Circular">
        <Detail id={id} />
      </WidgetBoundary>
    </div>
  );
}
