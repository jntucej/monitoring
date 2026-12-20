"use client";

import { Suspense, useCallback, useState } from "react";
import { Check, Clock, Inbox, Loader2, ScanLine, X } from "lucide-react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import {
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useAuthStore } from "@/stores/authStore";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { getAuthHeaders } from "@/lib/utils";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { passTicketInspection, useRoleInspectorHost } from "@/components/shared/roleInspectors";
import { PassQRCode } from "@/components/operator/PassQRCode";
import { ScannerAccessGuard } from "@/components/operator/ScannerAccessGuard";
import { GateAssignmentBadge } from "@/components/operator/GateAssignmentBadge";

/* ── response shapes (mirror /api/permissions) ── */

interface PermissionRow {
  id: string;
  ticket_number?: string;
  workflow_type?: string;
  current_stage?: string;
  status?: string;
  sla_deadline?: string | null;
  stage_history?: unknown;
  student?: {
    name?: string;
    unique_id?: string;
    student_details?: { roll?: string; year?: number; hostel_block?: string } | null;
  } | null;
  [key: string]: unknown;
}

interface PermissionsResponse {
  success: boolean;
  data: PermissionRow[];
  total?: number;
}

function safeText(v: string | number | null | undefined, fallback = "—"): string {
  const s = String(v ?? "").trim();
  if (!s || s === "undefined" || s === "NaN" || s.toLowerCase() === "null") return fallback;
  return s;
}

function PassVerificationInner() {
  const user = useAuthStore((s) => s.user);
  const { inspection, inspect, closeInspection, role } = useRoleInspectorHost();
  const [actingTicket, setActingTicket] = useState<string | null>(null);
  const [rejectingTicket, setRejectingTicket] = useState<string | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  // Only hostel workflow at main_gate stage (what the operator can verify)
  const queueUrl = "/api/permissions?workflow_type=hostel&stage=main_gate&status=PENDING";

  const { data, loading, error, refresh } = useApiResource<PermissionsResponse>(queueUrl, {
    ttlMs: 30_000,
  });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const rows = Array.isArray(data?.data) ? data.data : [];
  const busy = loading && !data;

  const act = useCallback(
    async (ticket: string, action: "APPROVE" | "REJECT", comment?: string) => {
      const key = `${ticket}:${action}`;
      setActingTicket(key);
      setActionError(null);
      try {
        const res = await fetch(`/api/permissions/${encodeURIComponent(ticket)}`, {
          method: "PATCH",
          headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
          body: JSON.stringify({ action, comment }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok || !json?.success) {
          setActionError(
            json?.error?.message || json?.error || `Could not ${action.toLowerCase()} pass ${ticket} (HTTP ${res.status}).`
          );
          return;
        }
        await refreshAll();
      } catch (err) {
        setActionError(err instanceof Error ? err.message : `Could not ${action.toLowerCase()} pass ${ticket}.`);
      } finally {
        setActingTicket(null);
      }
    },
    [refreshAll]
  );

  const handleRejectConfirm = (ticket: string) => {
    if (!rejectComment.trim()) return;
    void act(ticket, "REJECT", rejectComment.trim());
    setRejectingTicket(null);
    setRejectComment("");
  };

  const openPass = useCallback(
    (row: PermissionRow) => {
      const ticket = row.ticket_number ?? row.id;
      inspect(
        passTicketInspection(row, {
          role,
          onVerify: () => {
            void act(ticket, "APPROVE");
          },
          onReject: () => {
            setRejectingTicket(ticket);
            setRejectComment("");
          },
        })
      );
    },
    [inspect, role, act]
  );

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Pass Verification"
        subtitle="Verify student and visitor gate passes queued at the main gate"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
        onRefresh={() => void refreshAll()}
        refreshing={loading}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Verify student and visitor gate passes, approval signatures, and validity windows"
        contextLabel="Pass Verification Desk"
        statusSummary="Inspect QR digital passes, check active validity windows, and verify approver cryptographic signatures."
        why="Validating pass authenticity ensures students and visitors only cross perimeter points within their authorized time slots and designated gates."
        primaryAction={{ label: "Search Pass", href: "/operator/lookup" }}
        secondaryAction={{ label: "Daily Transactions", href: "/operator/transactions" }}
      />

      {/* Pass scan — gated behind gate assignment */}
      <ScannerAccessGuard target="Pass">
        <OperatorCard title="Scan Pass" description="Scan a visitor or student pass QR code to verify it at the gate">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className={operatorButtonClass("primary", "md")}
            >
                <ScanLine className="size-4" aria-hidden="true" />
                Open pass scanner
            </button>
            <p className="text-xs text-text-muted">
              Scans the pass QR code (ticket number) — never the internal UUID.
            </p>
          </div>
        </OperatorCard>
      </ScannerAccessGuard>

      {/* Gate assignment status */}
      <GateAssignmentBadge />

      {error && (
        <OperatorAlert
          tone="warning"
          action={
            <button
              type="button"
              onClick={() => void refresh()}
              className={operatorButtonClass("secondary", "sm")}
            >
              Retry
            </button>
          }
        >
          Queue unavailable: {error}
        </OperatorAlert>
      )}

      {actionError && (
        <OperatorAlert
          tone="danger"
          action={
            <button
              type="button"
              onClick={() => setActionError(null)}
              className={operatorButtonClass("secondary", "sm")}
            >
              Dismiss
            </button>
          }
        >
          {actionError}
        </OperatorAlert>
      )}

      <OperatorCard
        title="Verification queue"
        description="Pending hostel passes at the main-gate stage"
        action={
          <span className="text-xs text-text-muted">
            {busy ? "Loading…" : `${rows.length} in queue`}
          </span>
        }
        flush
      >
        {busy ? (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-text-muted" role="status">
            <Loader2 className="size-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Loading verification queue…
          </div>
        ) : rows.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Inbox className="mx-auto mb-2 size-5 text-text-muted" aria-hidden="true" />
            <p className="text-sm text-text-muted">
              Verification queue is clear — no pending passes at this stage.
            </p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {rows.map((row) => {
                const ticket = row.ticket_number ?? row.id;
                const key = `${ticket}:APPROVE`;
                const rejectKey = `${ticket}:REJECT`;
                const roll = row.student?.student_details?.roll;
                const sla = row.sla_deadline ? new Date(row.sla_deadline) : null;
                const slaBreached = sla ? sla.getTime() < Date.now() : false;
                return (
                  <li
                    key={row.id}
                    className="flex min-w-0 flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5"
                  >
                    <button
                      type="button"
                      onClick={() => openPass(row)}
                      className="min-w-0 flex-1 rounded-lg text-left transition-colors hover:text-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                      aria-label={`Inspect pass ${ticket}`}
                    >
                      <span className="block truncate text-sm font-semibold text-text-primary">
                        {row.student?.name || safeText(row.student?.unique_id, "Unknown applicant")}
                        {roll && (
                          <span className="ml-1.5 font-mono text-xs font-normal text-text-muted">
                            {roll}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-muted">
                        <span className="font-mono">{ticket}</span>
                        <span className="uppercase">
                          {safeText(row.workflow_type).replace(/_/g, " ")}
                        </span>
                        {sla && (
                          <span className={slaBreached ? "font-semibold text-action-danger" : ""}>
                            SLA{" "}
                            {sla.toLocaleString([], {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                            {slaBreached ? " · breached" : ""}
                          </span>
                        )}
                      </span>
                    </button>

                    {rejectingTicket === ticket ? (
                      <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={rejectComment}
                          onChange={(e) => setRejectComment(e.target.value)}
                          placeholder="Reason for rejection (required)"
                          aria-label="Rejection reason"
                          className="min-h-11 w-full rounded-lg border border-border bg-bg-base px-3 py-2 text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-56"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRejectConfirm(ticket)}
                            disabled={!rejectComment.trim() || actingTicket === rejectKey}
                            className={operatorButtonClass("danger", "sm")}
                          >
                            {actingTicket === rejectKey ? (
                              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                            ) : (
                              <X className="size-3.5" aria-hidden="true" />
                            )}
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingTicket(null);
                              setRejectComment("");
                            }}
                            className={operatorButtonClass("ghost", "sm")}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        <PassQRCode ticketNumber={ticket} size={80} />
                        <div className="flex flex-col gap-2">
                          <button
                            type="button"
                            onClick={() => void act(ticket, "APPROVE")}
                            disabled={actingTicket === key}
                            className={operatorButtonClass("success", "sm")}
                          >
                            {actingTicket === key ? (
                              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                            ) : (
                              <Check className="size-3.5" aria-hidden="true" />
                            )}
                            Verify &amp; Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingTicket(ticket);
                              setRejectComment("");
                            }}
                            className={operatorButtonClass("secondary", "sm", "text-action-danger")}
                          >
                            <X className="size-3.5" aria-hidden="true" />
                            Reject
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center gap-1.5 border-t border-border px-4 py-2.5 text-xs text-text-muted sm:px-5">
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              Auto-refreshes every 30 seconds. Select a ticket to inspect before acting.
            </div>
          </>
        )}
      </OperatorCard>

      <EntityInspector inspection={inspection} onClose={closeInspection} />
      <DrillDownNav
        links={[
          { href: "/operator", label: "Home" },
          { href: "/gate", label: "Gate" },
          { href: "/operator/pass-verification", label: "Pass Verification" },
          { href: "/operator/lookup", label: "Lookup" },
          { href: "/operator/transactions", label: "Transactions" },
        ]}
      />
    </div>
  );
}

export default function PassVerificationPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <PassVerificationInner />
    </Suspense>
  );
}
