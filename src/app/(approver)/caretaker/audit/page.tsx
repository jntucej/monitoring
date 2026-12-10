"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { EmptyState } from "@/components/shared/EmptyState";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { POLL_INTERVALS } from "@/config/app-constants";
import {
  History,
  Inbox,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Clock,
  Forward,
  AlertTriangle,
  ScrollText,
} from "lucide-react";

/* response shapes — from GET /api/permissions (the `permissions` table read) */

interface StageEntry {
  stage: string;
  actor_id?: string | null;
  actor?: { id?: string; name?: string; role?: string } | null;
  action: string;
  comment?: string | null;
  timestamp?: string | null;
  transition?: { from?: string; to?: string } | null;
}

interface AuditRow {
  id: string;
  ticket_number: string;
  workflow_type: string;
  current_stage: string;
  status: string;
  reason?: string | null;
  from_date?: string | null;
  to_date?: string | null;
  hostel_scope?: "boys" | "girls" | null;
  sla_deadline?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  stage_history?: StageEntry[] | null;
  student?: {
    name?: string;
    unique_id?: string;
    student_details?: { roll?: string } | null;
  } | null;
  requester?: { name?: string; role?: string } | null;
}

interface PermissionsResponse {
  success: boolean;
  data: AuditRow[];
  total?: number;
  error?: { code?: string; message?: string };
}

const CHAIN = ["caretaker", "deputy_warden", "hostel_manager", "principal"] as const;
const CHAIN_LABELS: Record<string, string> = {
  caretaker: "Caretaker",
  deputy_warden: "Deputy Warden",
  hostel_manager: "Hostel Manager",
  principal: "Principal",
};

type StatusFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED" | "ESCALATED" | "CANCELLED";

function statusPill(status: string): string {
  switch (status) {
    case "APPROVED":
    case "COMPLETED":
      return "border-emerald-400/30 bg-emerald-400/10 text-action-success";
    case "REJECTED":
    case "CANCELLED":
      return "border-rose-400/30 bg-rose-400/10 text-action-danger";
    case "ESCALATED":
      return "border-purple-400/30 bg-purple-400/10 text-unit-c";
    case "PENDING":
      return "border-amber-400/30 bg-amber-400/10 text-action-warning";
    default:
      return "border-border/30 bg-bg-elevated/10 text-text-muted";
  }
}

function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${statusPill(status)}`}
    >
      {status}
    </span>
  );
}

function fmtDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

/** The full chain tracker: every stage from creation to final disposition. */
function ChainTracker({
  history,
  currentStage,
  status,
}: {
  history: StageEntry[];
  currentStage: string;
  status: string;
}) {
  // Find the caretaker's entry in history (the audit subject of this page).
  const caretakerEntry = useMemo(
    () =>
      history.find(
        (e) =>
          e.stage === "caretaker" ||
          e.actor?.role === "caretaker" ||
          e.actor_id === undefined // creation entries may lack actor_id
      ),
    [history]
  );

  return (
    <div className="surface-card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-text-primary">Full Approval Chain</h3>
        <span className="text-xs text-text-muted">
          {history.length} event{history.length === 1 ? "" : "s"} logged
        </span>
      </div>

      {/* Visual chain */}
      <div className="flex items-center gap-0 mb-4">
        {CHAIN.map((role, i) => {
          const completed =
            status === "COMPLETED" ||
            status === "APPROVED" ||
            (status === "PENDING" && i < CHAIN.indexOf(currentStage as (typeof CHAIN)[number])) ||
            (status === "ESCALATED" && i < CHAIN.indexOf(currentStage as (typeof CHAIN)[number]));
          const isCurrent = (status === "PENDING" || status === "REJECTED") && currentStage === role;
          const rejected = status === "REJECTED";
          const isCaretaker = role === "caretaker";
          return (
            <div key={role} className="flex items-center flex-1 last:flex-none">
              <div className="flex flex-col items-center gap-1 min-w-0">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border text-xs font-bold ${
                    rejected && isCurrent
                      ? "border-rose-400/40 bg-rose-400/10 text-action-danger"
                      : completed
                        ? "border-emerald-400/40 bg-emerald-400/10 text-action-success"
                        : isCaretaker
                          ? "border-earth-400/50 bg-earth-400/10 text-earth-400"
                          : "border-border text-text-muted"
                  }`}
                  style={isCaretaker ? { borderColor: "var(--accent-earth, #a88b5a)", background: "rgba(168,139,90,0.1)", color: "var(--accent-earth, #a88b5a)" } : undefined}
                >
                  {i + 1}
                </div>
                <span className="text-[10px] text-text-muted text-center leading-tight">{CHAIN_LABELS[role]}</span>
              </div>
              {i < CHAIN.length - 1 && (
                <div className={`flex-1 h-px mx-1 ${completed ? "bg-emerald-400/40" : "bg-border"}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* Event log */}
      {history.length === 0 ? (
        <p className="text-xs text-text-muted py-2">No events logged yet — ticket just created.</p>
      ) : (
        <ol className="space-y-2">
          {history.map((e, i) => {
            const isCaretaker = e.stage === "caretaker" || e.actor?.role === "caretaker";
            return (
              <li
                key={`${i}-${e.timestamp ?? ""}`}
                className={`flex items-start gap-2 p-2 rounded-lg text-xs ${
                  isCaretaker ? "bg-earth-400/10 border border-earth-400/20" : "bg-bg-elevated/30"
                }`}
                style={isCaretaker ? { background: "rgba(168,139,90,0.06)", borderColor: "rgba(168,139,90,0.2)" } : undefined}
              >
                <div className="shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[10px] mt-0.5"
                  style={isCaretaker ? { background: "rgba(168,139,90,0.15)" } : undefined}
                >
                  {i + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-text-primary">
                      {e.actor?.name ?? (isCaretaker ? "Caretaker" : CHAIN_LABELS[e.stage] ?? e.stage)}
                    </span>
                    {isCaretaker && (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-medium"
                        style={{ background: "rgba(168,139,90,0.15)", color: "var(--accent-earth, #a88b5a)" }}
                      >
                        CARETAKER
                      </span>
                    )}
                    <span className="text-text-muted">{e.action}</span>
                    {e.transition && (
                      <span className="text-text-muted">
                        {(() => {
                          const from = e.transition!.from;
                          const to = e.transition!.to;
                          return (from ? CHAIN_LABELS[from] ?? from : from) + " → " + (to ? CHAIN_LABELS[to] ?? to : to);
                        })()}
                      </span>
                    )}
                  </div>
                  {e.comment && <p className="text-text-muted mt-0.5 line-clamp-2">{e.comment}</p>}
                  <p className="text-[10px] text-text-muted/70 mt-0.5">{fmtDateTime(e.timestamp)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

function AuditRowCard({ row, onOpen }: { row: AuditRow; onOpen: () => void }) {
  const history = row.stage_history ?? [];
  const studentName = row.student?.name ?? row.requester?.name ?? "Unknown";
  const roll = row.student?.student_details?.roll;
  const caretakerAction = useMemo(
    () => history.find((e) => e.stage === "caretaker" || e.actor?.role === "caretaker"),
    [history]
  );

  return (
    <div className="surface-card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href={`/permissions/${row.ticket_number}`}
              target="_blank"
              className="font-mono text-sm font-semibold text-text-primary hover:text-accent-primary truncate"
              onClick={(e) => {
                // stop drill-down; open in the standard ticket detail view
              }}
            >
              {row.ticket_number}
            </Link>
            <StatusPill status={row.status} />
            {row.hostel_scope && (
              <span className="px-1.5 py-0.5 rounded text-[10px] bg-bg-elevated/50 text-text-muted border border-border">
                {row.hostel_scope === "boys" ? "Boys" : "Girls"} Hostel
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted mt-1">
            {studentName}
            {roll ? ` (${roll})` : ""} · {row.workflow_type.replace(/_/g, " ")}
            {row.reason ? ` · ${row.reason}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="shrink-0 flex items-center gap-1 text-xs font-medium text-accent-primary hover:underline whitespace-nowrap"
        >
          View full record <ArrowRight className="w-3 h-3" />
        </button>
      </div>

      {caretakerAction ? (
        <div
          className="text-xs p-2 rounded-lg border"
          style={{ background: "rgba(168,139,90,0.05)", borderColor: "rgba(168,139,90,0.2)", color: "var(--accent-earth, #a88b5a)" }}
        >
          <span className="font-medium">Your action:</span>{" "}
          {caretakerAction.action}
          {caretakerAction.comment ? ` — "${caretakerAction.comment}"` : ""}{" "}
          ({fmtDateTime(caretakerAction.timestamp)})
        </div>
      ) : (
        <div className="text-xs p-2 rounded-lg border border-amber-400/30 bg-amber-400/10 text-action-warning">
          <span className="font-medium">In-flight:</span> no caretaker-stage decision logged yet
          — ticket is still before or at your stage.
        </div>
      )}

      <div className="flex items-center gap-4 text-[11px] text-text-muted flex-wrap">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" /> SLA {fmtDateTime(row.sla_deadline)}
        </span>
        <span className="flex items-center gap-1">
          <History className="w-3 h-3" /> {history.length} event{history.length === 1 ? "" : "s"}
        </span>
        <span className="flex items-center gap-1">
          <ScrollText className="w-3 h-3" /> Updated {fmtDateTime(row.updated_at)}
        </span>
      </div>

      <div className="border-t border-border pt-2">
        <ChainTracker history={history} currentStage={row.current_stage} status={row.status} />
      </div>
    </div>
  );
}

function CaretakerAuditInner() {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selected, setSelected] = useState<AuditRow | null>(null);

  const url = `/api/permissions?limit=200&offset=0`;
  const { data, loading, error, refresh } = useApiResource<PermissionsResponse>(url, {
    enabled: true,
  });
  usePolling(
    () => refresh(),
    { intervalMs: POLL_INTERVALS.fast, enabled: !loading && !error },
  );

  const rows = useMemo(() => {
    const all = Array.isArray(data?.data) ? data.data : [];
    if (statusFilter === "ALL") return all;
    return all.filter((r) => r.status === statusFilter);
  }, [data, statusFilter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const openRow = useCallback((row: AuditRow) => setSelected(row), []);
  const closeRow = useCallback(() => setSelected(null), []);

  return (
    <WidgetBoundary title="Audit Report">
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-6 md:px-6 min-w-0">
          <ContextSituationBar
          roleLabel="Caretaker"
          purpose="Complete audit trail of every pass you approved — from creation through the full chain to final disposition"
          why="Every approval decision is logged with actor, action, comment, and timestamp so the record is fully traceable and verifiable."
          contextLabel="Caretaker Audit Report"
          statusSummary={`${rows.length} ticket${rows.length === 1 ? "" : "s"} in scope · ${rows.filter((r) => r.status === "PENDING").length} in-flight`}
          severity="info"
          primaryAction={{ label: "Live Queue", href: "/caretaker" }}
          secondaryActions={[
            { label: "Maintenance", href: "/caretaker/maintenance" },
            { label: "Today", href: "/caretaker/home" },
          ]}
        />

        {/* Filter row */}
        <div className="flex items-center gap-2 flex-wrap">
          {(["ALL", "PENDING", "APPROVED", "REJECTED", "COMPLETED", "ESCALATED"] as StatusFilter[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                statusFilter === s
                  ? "bg-bg-elevated-primary/15 border-accent-primary/40 text-accent-primary"
                  : "bg-bg-elevated/30 border-border text-text-muted hover:text-text-primary"
              }`}
            >
              {s}
              {s !== "ALL" && counts[s] ? ` (${counts[s]})` : ""}
            </button>
          ))}
        </div>

        {/* Error banner */}
        {error && (
          <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger flex items-center justify-between gap-2 min-w-0">
            <span className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">{error}</span>
            </span>
            <button
              type="button"
              onClick={refresh}
              className="px-3 py-1 text-xs font-semibold rounded-lg hover:bg-rose-500/20 shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading */}
        {loading && !data && (
          <div className="surface-card p-8 flex flex-col items-center gap-2 text-text-muted">
            <Clock className="w-5 h-5 animate-pulse" />
            <p className="text-sm">Loading audit records…</p>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && rows.length === 0 && (
          <EmptyState
            icon={<Inbox className="w-5 h-5 text-text-muted" />}
            title="No tickets in scope"
            description="No permission tickets have passed through the caretaker stage yet. Once you approve or reject a pass, the full record appears here."
            reason="clear_queue"
            action={
              <Link href="/caretaker" className="text-sm font-medium text-accent-primary hover:underline">
                Open live queue →
              </Link>
            }
          />
        )}

        {/* Rows */}
        {!loading && !error && rows.length > 0 && (
          <div className="space-y-3">
            {rows.map((row) => (
              <AuditRowCard key={row.id} row={row} onOpen={() => openRow(row)} />
            ))}
          </div>
        )}
      </div>

      {/* Drilled-down full record */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm"
          onClick={closeRow}
          role="presentation"
        >
          <div
            className="surface-card w-full max-w-3xl max-h-[85vh] overflow-y-auto m-0 sm:m-4 rounded-xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={`Full record: ${selected.ticket_number}`}
          >
            <div className="sticky top-0 bg-bg-surface border-b border-border p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-semibold text-text-primary">{selected.ticket_number}</span>
                  <StatusPill status={selected.status} />
                </div>
                <p className="text-xs text-text-muted mt-0.5">
                  {selected.student?.name ?? "Unknown"} · {selected.workflow_type.replace(/_/g, " ")} ·
                  {selected.from_date ? ` from ${fmtDateTime(selected.from_date)}` : ""}
                  {selected.to_date ? ` to ${fmtDateTime(selected.to_date)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={`/permissions/${selected.ticket_number}`}
                  className="text-xs font-medium text-accent-primary hover:underline whitespace-nowrap"
                >
                  Open in detail view
                </Link>
                <button
                  type="button"
                  onClick={closeRow}
                  className="text-text-muted hover:text-text-primary text-sm font-medium"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="p-4 space-y-3">
              {/* Request metadata */}
              <div className="surface-card p-4 text-sm">
                <h3 className="text-sm font-semibold text-text-primary mb-2">Request</h3>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-text-muted">
                  <dt>Reason</dt>
                  <dd className="text-text-primary">{selected.reason ?? "—"}</dd>
                  <dt>Requester</dt>
                  <dd className="text-text-primary">
                    {selected.requester?.name ?? "—"} {selected.requester?.role ? `(${selected.requester.role})` : ""}
                  </dd>
                  <dt>Hostel scope</dt>
                  <dd className="text-text-primary">{selected.hostel_scope ?? "—"}</dd>
                  <dt>Priority</dt>
                  <dd className="text-text-primary">—</dd>
                  <dt>Created</dt>
                  <dd className="text-text-primary">{fmtDateTime(selected.created_at)}</dd>
                  <dt>Updated</dt>
                  <dd className="text-text-primary">{fmtDateTime(selected.updated_at)}</dd>
                  <dt>SLA deadline</dt>
                  <dd className="text-text-primary">{fmtDateTime(selected.sla_deadline)}</dd>
                </dl>
              </div>

              <ChainTracker
                history={selected.stage_history ?? []}
                currentStage={selected.current_stage}
                status={selected.status}
              />

              <p className="text-xs text-text-muted">
                Full ticket detail with documents, biometrics, and actions is available in the{" "}
                <Link href={`/permissions/${selected.ticket_number}`} className="text-accent-primary hover:underline">
                  standard ticket view
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/caretaker", label: "Approvals" },
          { href: "/caretaker/home", label: "Today" },
          { href: "/caretaker/audit", label: "Audit" },
          { href: "/caretaker/maintenance", label: "Maintenance" },
          { href: "/caretaker/workers", label: "Workers" },
        ]}
      />
    </WidgetBoundary>
  );
}

export default function CaretakerAuditPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <CaretakerAuditInner />
    </Suspense>
  );
}
