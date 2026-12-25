"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import { useEffect } from "react";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { formatDateTime } from "@/lib/utils";
import { useRoleContext } from "@/hooks/useRoleContext";
import {
  ArrowLeft,
  FileText,
  ShieldCheck,
  GitBranch,
  User,
  Paperclip,
  Clock,
} from "lucide-react";
import type { CaseRow } from "@/lib/institutional/cases";

const CASE_TYPE_LABEL: Record<string, string> = {
  gate_pass: "Gate pass",
  hostel_leave: "Hostel leave",
  hostel_discipline: "Hostel discipline",
  academic_status: "Academic status",
  exam_integrity: "Exam integrity",
  complaint: "Complaint",
  security_incident: "Security incident",
  emergency: "Emergency",
  delegation: "Delegation",
  mess: "Mess",
  medical: "Medical",
};

const RISK_TONE: Record<string, string> = {
  CRITICAL: "bg-red-500/10 text-red-600",
  HIGH: "bg-rose-500/10 text-rose-600",
  MEDIUM: "bg-amber-500/10 text-amber-600",
  LOW: "bg-blue-500/10 text-blue-600",
  NONE: "bg-bg-elevated text-text-muted",
};

interface EvidenceItem {
  evidence_id: string;
  kind: string;
  reference_id: string | null;
  note: string | null;
  added_by: string | null;
  added_at: string;
}

interface DocumentItem {
  evidence_id: string;
  kind: string;
  reference_id: string | null;
  note: string | null;
  added_by: string | null;
  added_at: string;
}

interface CaseDetailPayload {
  case: CaseRow & { events?: Array<{ event: string; detail: unknown; created_at: string }> };
  evidence: EvidenceItem[];
}

type CaseDetailResponse = { success?: boolean; data: CaseDetailPayload };

function KVRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-border-1 last:border-0">
      <dt className="text-xs text-text-muted shrink-0">{label}</dt>
      <dd className="text-xs text-text-primary text-right min-w-0 break-words">{children}</dd>
    </div>
  );
}

/**
 * /principal/cases/[id] — dedicated page for one institutional case.
 * Overview, risk & authority, evidence, timeline, payload — all on the
 * page, no drawers.
 */
export default function CaseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const caseId = id ?? "";
  const role = useRoleContext();

  const { data, loading } = useApiResource<CaseDetailResponse>(
    `/api/cases/${encodeURIComponent(caseId)}`,
    { ttlMs: 15_000, enabled: !!caseId },
  );

  async function uploadDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!docFile || !caseId) return;
    setDocUploading(true);
    setDocError(null);
    try {
      const fd = new FormData();
      fd.append("file", docFile);
      if (docNote) fd.append("note", docNote);
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/documents`, { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error?.message || j?.message || "Upload failed");
      setDocFile(null);
      setDocNote("");
      await refreshDocs();
    } catch (err) {
      setDocError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setDocUploading(false);
    }
  }

  const c = data?.data?.case;
  const evidence = data?.data?.evidence ?? [];
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [docFile, setDocFile] = useState<File | null>(null);
  const [docNote, setDocNote] = useState("");
  const [docUploading, setDocUploading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  async function refreshDocs() {
    if (!caseId) return;
    try {
      const res = await fetch(`/api/cases/${encodeURIComponent(caseId)}/documents`, { headers: { "Content-Type": "application/json" } });
      const j = await res.json();
      if (j?.documents) setDocs(j.documents as DocumentItem[]);
    } catch { /* ignore */ }
  }
  // load docs on mount
  useEffect(() => { refreshDocs(); }, [caseId]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={c ? `${CASE_TYPE_LABEL[c.type] ?? c.type} · ${c.ref}` : "Case Record"}
        subtitle={c ? `Opened ${formatDateTime(c.created_at)} — state ${c.state}` : "Loading…"}
      />

      <div className="flex items-center justify-between gap-3">
        <Link
          href="/principal/cases"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="size-3.5" />
          Back to Case Register
        </Link>
        {c && (
          <span className={`rounded px-2 py-0.5 text-[11px] font-bold uppercase ${RISK_TONE[c.risk] ?? RISK_TONE.NONE}`}>
            {c.risk} risk
          </span>
        )}
      </div>

      <ContextSituationBar
        roleLabel="Principal"
        purpose="Complete forensic record of one institutional case"
        why="A self-contained case record supports disciplinary integrity, audit, and dispute resolution."
        contextLabel="Case Record"
        statusSummary={
          c
            ? `${CASE_TYPE_LABEL[c.type] ?? c.type} ${c.ref} — state ${c.state}, risk ${c.risk}.`
            : "Loading case…"
        }
        primaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
        secondaryAction={{ label: "Escalations", href: "/principal/escalations" }}
      />

      {loading && !c ? (
        <Loading />
      ) : !c ? (
        <EmptyState
          title="Case not found"
          description="This case does not exist or is not visible to your role."
        />
      ) : (
        <div className="space-y-4">
          {/* Overview */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <FileText className="size-4 text-action-primary" />
              Overview
            </h2>
            <dl>
              <KVRow label="Type">{CASE_TYPE_LABEL[c.type] ?? c.type}</KVRow>
              <KVRow label="Reference">
                <span className="font-mono text-[11px]">{c.ref}</span>
              </KVRow>
              <KVRow label="State">
                <span className="font-mono">{c.state}</span>
              </KVRow>
              <KVRow label="Subject">
                <span className="font-mono text-[11px]">
                  {c.subject_type} · {c.subject_id}
                </span>
              </KVRow>
              <KVRow label="Origin">{c.origin ?? "system"}</KVRow>
              <KVRow label="Scope">{c.entity_scope ?? "institution"}</KVRow>
              <KVRow label="Case ID">
                <span className="font-mono text-[11px]">{c.id}</span>
              </KVRow>
            </dl>
          </section>

          {/* Risk & authority */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <ShieldCheck className="size-4 text-action-primary" />
              Risk &amp; Authority
            </h2>
            <dl>
              <KVRow label="Risk level">
                <span className={`font-bold uppercase ${RISK_TONE[c.risk] ?? ""}`}>{c.risk}</span>
              </KVRow>
              <KVRow label="Authority role">{c.authority_role ?? "ladder"}</KVRow>
              <KVRow label="Authority context">{c.authority_context ?? "—"}</KVRow>
              {c.sla_due_at && (
                <KVRow label="SLA due">
                  <span className={new Date(c.sla_due_at).getTime() < Date.now() ? "text-rose-600 font-semibold" : ""}>
                    {formatDateTime(c.sla_due_at)}
                  </span>
                </KVRow>
              )}
            </dl>
          </section>

          {/* Timeline */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Clock className="size-4 text-action-primary" />
              Timeline
            </h2>
            <ol className="space-y-2">
              <li className="flex items-start gap-2 text-xs">
                <span className="mt-1 size-2 rounded-full bg-text-muted shrink-0" />
                <div>
                  <p className="text-text-primary">
                    {c.created_by ? `Opened by ${c.created_by}` : "Case opened"}
                  </p>
                  <p className="text-text-muted text-[11px]">{formatDateTime(c.created_at)}</p>
                </div>
              </li>
              {c.events && c.events.length > 0 && c.events.map((ev, i) => (
                <li key={i} className="flex items-start gap-2 text-xs">
                  <span className="mt-1 size-2 rounded-full bg-amber-500 shrink-0" />
                  <div>
                    <p className="text-text-primary">{ev.event}</p>
                    <p className="text-text-muted text-[11px]">{formatDateTime(ev.created_at)}</p>
                  </div>
                </li>
              ))}
              {c.resolved_at && (
                <li className="flex items-start gap-2 text-xs">
                  <span className="mt-1 size-2 rounded-full bg-emerald-500 shrink-0" />
                  <div>
                    <p className="text-text-primary">
                      {c.resolved_by ? `Resolved by ${c.resolved_by}` : "Resolved"}
                    </p>
                    <p className="text-text-muted text-[11px]">{formatDateTime(c.resolved_at)}</p>
                  </div>
                </li>
              )}
            </ol>
          </section>

          {/* Evidence */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Paperclip className="size-4 text-action-primary" />
              Evidence ({evidence.length})
            </h2>
            {evidence.length > 0 ? (
              <ul className="space-y-1.5">
                {evidence.map((ev) => (
                  <li key={ev.evidence_id} className="rounded-lg bg-bg-elevated px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-text-primary">{ev.kind}</span>
                      <span className="text-[11px] text-text-muted">{formatDateTime(ev.added_at)}</span>
                    </div>
                    {ev.note && <p className="mt-0.5 text-text-secondary">{ev.note}</p>}
                    {ev.reference_id && (
                      <p className="mt-0.5 font-mono text-[10px] text-text-muted">
                        ref: {ev.reference_id}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No evidence items recorded for this case.</p>
            )}
          </section>

          {/* Documents */}
          <section className="surface-card p-4 space-y-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Paperclip className="size-4 text-action-primary" />
              Documents ({docs.length})
            </h2>
            {docs.length > 0 ? (
              <ul className="space-y-1.5">
                {docs.map((d) => (
                  <li key={d.evidence_id} className="rounded-lg bg-bg-elevated px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-text-primary truncate">
                        {d.reference_id ?? "document"}
                      </span>
                      <span className="text-[11px] text-text-muted">{formatDateTime(d.added_at)}</span>
                    </div>
                    {d.note && <p className="mt-0.5 text-text-secondary">{d.note}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-text-muted">No documents uploaded for this case.</p>
            )}
            <form onSubmit={uploadDoc} className="mt-3 space-y-2 border-t border-border pt-3">
              <input
                type="file"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="block w-full text-xs text-text-secondary"
              />
              <input
                type="text"
                value={docNote}
                onChange={(e) => setDocNote(e.target.value)}
                placeholder="Optional note"
                className="w-full rounded-lg border border-border bg-bg-elevated px-2 py-1.5 text-xs text-text-primary"
              />
              {docError && <p className="text-xs text-rose-600">{docError}</p>}
              <button
                type="submit"
                disabled={!docFile || docUploading}
                className="rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {docUploading ? "Uploading…" : "Upload document"}
              </button>
            </form>
          </section>

          {/* Payload */}
          {c.payload && Object.keys(c.payload as object).length > 0 && (
            <section className="surface-card p-4 space-y-2">
              <h2 className="text-sm font-semibold text-text-primary">Payload</h2>
              <pre className="rounded-lg bg-bg-elevated p-3 text-[11px] text-text-muted whitespace-pre-wrap break-all max-h-64 overflow-auto">
                {JSON.stringify(c.payload, null, 2)}
              </pre>
            </section>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-2">
            <Link
              href="/principal/decisions"
              className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              <FileText className="size-3.5" />
              {role.isPrincipal ? "Decide on this case" : "Decision ledger"}
            </Link>
            <Link
              href="/principal/escalations"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <GitBranch className="size-3.5" /> Escalations
            </Link>
            <Link
              href="/principal/emergency"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
            >
              <User className="size-3.5" /> Emergency state
            </Link>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal/cases", label: "Case Register" },
          { href: "/principal/decisions", label: "Decision Ledger" },
          { href: "/principal/escalations", label: "Escalations" },
          { href: "/principal", label: "Command Center" },
        ]}
      />
    </div>
  );
}
