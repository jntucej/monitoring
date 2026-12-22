"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Search, Filter, RefreshCw, AlertCircle, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PermissionRow, type PermissionItem } from "./PermissionRow";
import { BulkActionsBar } from "./BulkActionsBar";
import { PermissionDetailPanel } from "./PermissionDetailPanel";
import { EntityInspector } from "@/components/shared/EntityInspector";
import { richTicketInspection } from "@/components/shared/inspectionModels";
import { useUIStore } from "@/stores/uiStore";
import { useAuthStore } from "@/stores/authStore";
import { getAuthHeaders } from "@/lib/utils";
import { invalidateApiCache } from "@/hooks/useApiResource";
import { ConfirmDialog } from "@/components/admin/shared/ConfirmDialog";
import {
  LevelBadge,
  ForwardedFromChip,
  DirectBadge,
  sortHostelTickets,
  type HostelTicketRow,
} from "./HostelTicketBadges";

export interface PermissionListProps {
  title: string;
  description?: string;
  subtitle?: string;
  workflowType?: string;
  stageFilter?: string;
  currentStage?: string;
  hostelScope?: "boys" | "girls";
  initialPermissions?: PermissionItem[];
  fetchUrl?: string;
  allowForward?: boolean;
}

export function PermissionList({
  title,
  description,
  subtitle,
  workflowType,
  stageFilter,
  currentStage,
  hostelScope,
  initialPermissions = [],
  fetchUrl,
  allowForward = false,
}: PermissionListProps) {
  const [permissions, setPermissions] = useState<PermissionItem[]>(initialPermissions);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedTickets, setSelectedTickets] = useState<Set<string>>(new Set());
  const [activeDetailTicket, setActiveDetailTicket] = useState<string | null>(null);
  const [activeInspectTicket, setActiveInspectTicket] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const addToast = useUIStore((s) => s.addToast);
  /** Pending destructive action awaiting user confirmation. */
  const [pendingAction, setPendingAction] = useState<{
    ticket: string;
    action: "APPROVE" | "REJECT" | "FORWARD" | "ESCALATE";
    comment?: string;
    bulk: boolean;
  } | null>(null);
  const viewerRole = useAuthStore((s) => s.role);

  const effectiveDescription = description || subtitle || "";
  const effectiveStage = stageFilter || currentStage;

  const getEffectiveUrl = useCallback(() => {
    if (fetchUrl) return fetchUrl;
    const params = new URLSearchParams();
    if (workflowType) params.set("workflowType", workflowType);
    if (effectiveStage) params.set("stage", effectiveStage);
    if (hostelScope) params.set("hostelScope", hostelScope);
    const qs = params.toString();
    return `/api/permissions${qs ? `?${qs}` : ""}`;
  }, [fetchUrl, workflowType, effectiveStage, hostelScope]);

  const fetchPermissions = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const url = getEffectiveUrl();
      const res = await fetch(url, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setPermissions(json.data);
      } else {
        const msg = json.error?.message || "Failed to load permissions";
        setFetchError(msg);
        addToast({
          message: msg,
          variant: "error",
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Network error";
      setFetchError(msg);
      addToast({
        message: msg,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [getEffectiveUrl, addToast]);

  // When the parent has no rows yet (initial load / genuinely empty queue),
  // fetch once ourselves. Keyed on `initialPermissions.length` — the parent
  // passes a fresh `[]` reference on every render, which used to re-fetch
  // the queue on every parent re-render while the queue was empty.
  useEffect(() => {
    if (initialPermissions.length > 0) return;
    let ignore = false;
    const url = getEffectiveUrl();
    fetch(url, {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((json) => {
        if (ignore) return;
        if (json.success && Array.isArray(json.data)) {
          setPermissions(json.data);
          setFetchError(null);
        } else {
          // Surface the failure instead of falling through to the misleading
          // "No permission requests found" empty state.
          setFetchError(json.error?.message || "Failed to load the permission queue.");
        }
      })
      .catch((err: unknown) => {
        if (!ignore) {
          setFetchError(err instanceof Error ? err.message : "Network error — could not load the queue.");
        }
      });

    return () => {
      ignore = true;
    };
  }, [getEffectiveUrl, initialPermissions.length]);

  // When the parent has rows, its polled data is the source of truth (the
  // parent's useApiResource owns the fetch cycle — mirroring it here without
  // re-fetching is what prevented the double-fetch storm on exam/permissions).
  // Local `permissions` state is only used when we fetched on our own.
  const sourcePermissions = initialPermissions.length > 0 ? initialPermissions : permissions;

  const filteredPermissions = useMemo(() => {
    const filtered = sourcePermissions.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) {
        return false;
      }
      if (!searchQuery) return true;
      const q = searchQuery.toLowerCase();
      const studentName = p.student?.name?.toLowerCase() || "";
      const roll = p.student?.student_details?.roll?.toLowerCase() || "";
      const ticket = p.ticket_number?.toLowerCase() || "";
      return studentName.includes(q) || roll.includes(q) || ticket.includes(q);
    });
    // Pinned (forwarded to me) -> SLA-overdue -> rest.
    return sortHostelTickets(filtered, viewerRole);
  }, [sourcePermissions, searchQuery, statusFilter, viewerRole]);

  const handleToggleSelect = (ticket: string) => {
    setSelectedTickets((prev) => {
      const next = new Set(prev);
      if (next.has(ticket)) {
        next.delete(ticket);
      } else {
        next.add(ticket);
      }
      return next;
    });
  };

  const handleSelectAllFiltered = () => {
    if (selectedTickets.size === filteredPermissions.length && filteredPermissions.length > 0) {
      setSelectedTickets(new Set());
    } else {
      setSelectedTickets(new Set(filteredPermissions.map((p) => p.ticket_number)));
    }
  };

  const handleSingleAction = (
    ticket: string,
    action: "APPROVE" | "REJECT" | "FORWARD" | "ESCALATE",
    comment?: string
  ) => {
    setPendingAction({ ticket, action, comment, bulk: false });
  };

  const handleBulkAction = async (
    action: "APPROVE" | "REJECT" | "FORWARD",
    comment?: string
  ) => {
    if (selectedTickets.size === 0) return;
    setPendingAction({
      ticket: Array.from(selectedTickets)[0],
      action,
      comment,
      bulk: true,
    });
  };

  const executePendingAction = async () => {
    if (!pendingAction) return;
    const { ticket, action, comment, bulk } = pendingAction;
    setActionLoading(true);
    try {
      if (bulk) {
        let successCount = 0;
        let failCount = 0;
        for (const t of Array.from(selectedTickets)) {
          try {
            const res = await fetch(
              `/api/permissions/${encodeURIComponent(t)}`,
              {
                method: "PATCH",
                headers: getAuthHeaders(),
                body: JSON.stringify({ action, comment }),
              }
            );
            const json = await res.json();
            if (json.success) successCount++;
            else failCount++;
          } catch {
            failCount++;
          }
        }
        addToast({
          message: `Bulk ${action.toLowerCase()}: ${successCount} succeeded, ${failCount} failed`,
          variant: failCount > 0 ? "warning" : "success",
        });
        setSelectedTickets(new Set());
        // Nudge the page-level KPI hooks (useApiResource) to revalidate so
        // pending counts don't sit stale until the next 30s poll.
        invalidateApiCache("/api/permissions");
        await fetchPermissions();
      } else {
        const res = await fetch(`/api/permissions/${encodeURIComponent(ticket)}`, {
          method: "PATCH",
          headers: getAuthHeaders(),
          body: JSON.stringify({ action, comment }),
        });
        const json = await res.json();
        if (json.success) {
          addToast({
            message: `Ticket ${ticket} ${action.toLowerCase()}d successfully`,
            variant: action === "REJECT" ? "info" : "success",
          });
          invalidateApiCache("/api/permissions");
          await fetchPermissions();
        } else {
          addToast({
            message: json.error?.message || `Failed to ${action.toLowerCase()} ticket`,
            variant: "error",
          });
        }
      }
    } catch (err: unknown) {
      addToast({
        message: err instanceof Error ? err.message : "Action failed",
        variant: "error",
      });
    } finally {
      setPendingAction(null);
      setActionLoading(false);
    }
  };

  return (
    <>
      <div className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 min-w-0">
        <div className="min-w-0">
          <p className="text-xl sm:text-2xl font-bold text-text-primary min-w-0 truncate">{title}</p>
          {effectiveDescription && (
            <p className="text-sm text-text-secondary mt-1 min-w-0">{effectiveDescription}</p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="secondary"
            onClick={fetchPermissions}
            loading={loading}
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="surface-card flex flex-col md:flex-row md:items-center md:justify-between gap-3 bg-bg-surface p-3 min-w-0">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, roll, or ticket..."
            className="pl-9 text-sm"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end min-w-0">
          <div className="flex items-center gap-1.5 text-xs text-text-muted mr-2 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            <span>Status:</span>
          </div>
          <div className="flex items-center gap-1 overflow-x-auto min-w-0">
            {["ALL", "PENDING", "APPROVED", "REJECTED"].map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  statusFilter === status
                    ? "bg-action-primary text-white"
                    : "bg-bg-elevated text-text-secondary hover:bg-bg-surface"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filteredPermissions.length > 0 && (
        <div className="flex items-center justify-between px-1 text-xs text-text-muted min-w-0">
          <button
            type="button"
            onClick={handleSelectAllFiltered}
            className="hover:text-text-primary font-medium min-w-0"
          >
            {selectedTickets.size === filteredPermissions.length
              ? "Deselect all visible"
              : `Select all visible (${filteredPermissions.length})`}
          </button>
          <span className="shrink-0">Showing {filteredPermissions.length} requests</span>
        </div>
      )}

      {loading && filteredPermissions.length === 0 ? (
        <div className="surface-card flex items-center justify-center gap-2 p-12 bg-bg-surface text-sm text-text-muted min-w-0">
          <Loader2 className="w-5 h-5 animate-spin" />
          Loading queue…
        </div>
      ) : filteredPermissions.length === 0 ? (
        fetchError ? (
          <div className="surface-card bg-amber-500/10 flex flex-col items-center justify-center p-12 text-center space-y-3 min-w-0">
            <AlertCircle className="size-6 text-action-warning" />
            <div className="space-y-1 max-w-md">
              <h3 className="text-base font-semibold text-text-primary">Queue failed to load</h3>
              <p className="text-xs text-text-muted">{fetchError}</p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void fetchPermissions()}
              loading={loading}
              disabled={loading}
            >
              <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              Retry
            </Button>
          </div>
        ) : (
          <div className="surface-card flex flex-col items-center justify-center p-12 bg-bg-surface text-center space-y-3 min-w-0">
            <AlertCircle className="size-6 text-text-muted" />
            <div className="space-y-1 max-w-md">
              <h3 className="text-base font-semibold text-text-primary">
                No permission requests found
              </h3>
              <p className="text-xs text-text-muted">
                {searchQuery || statusFilter !== "ALL"
                  ? "No items match your active search or filter criteria."
                  : "There are currently no permission requests assigned to this queue."}
              </p>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-3 min-w-0">
          {filteredPermissions.map((req) => {
            const hostelRow = req as HostelTicketRow;
            const showBadges =
              hostelRow.routed_to_role ||
              hostelRow.forwarded_from_role ||
              hostelRow.direct_generated;
            return (
              <div key={req.id || req.ticket_number} className="space-y-1.5 min-w-0">
                {showBadges && (
                  <div className="flex flex-wrap items-center gap-1.5 px-1">
                    <LevelBadge row={hostelRow} fallbackStage={req.current_stage} />
                    <ForwardedFromChip row={hostelRow} />
                    <DirectBadge row={hostelRow} />
                  </div>
                )}
                <PermissionRow
                  request={req}
                  isSelected={selectedTickets.has(req.ticket_number)}
                  onToggleSelect={handleToggleSelect}
                  onViewDetails={(ticket) => setActiveInspectTicket(ticket)}
                  onQuickApprove={(ticket) => handleSingleAction(ticket, "APPROVE")}
                  onQuickReject={(ticket) => handleSingleAction(ticket, "REJECT")}
                  loadingAction={actionLoading}
                />
              </div>
            );
          })}
        </div>
      )}

      <BulkActionsBar
        selectedCount={selectedTickets.size}
        onApprove={() => handleBulkAction("APPROVE")}
        onReject={(comment) => handleBulkAction("REJECT", comment)}
        onForward={allowForward ? (comment) => handleBulkAction("FORWARD", comment) : undefined}
        onClear={() => setSelectedTickets(new Set())}
        isLoading={actionLoading}
      />

      {activeInspectTicket && (
        (() => {
          const item = sourcePermissions.find((p) => p.ticket_number === activeInspectTicket) ?? null;
          const inspection = item
            ? richTicketInspection(
                {
                  ticket_number: item.ticket_number,
                  workflow_type: item.workflow_type,
                  status: item.status,
                  current_stage: item.current_stage,
                  reason: item.reason ?? null,
                  from_date: item.from_date ?? item.fromDate ?? null,
                  to_date: item.to_date ?? item.toDate ?? null,
                  student: item.student ?? null,
                  sla_deadline: item.sla_deadline ?? null,
                },
                () => {
                  setActiveInspectTicket(null);
                  setActiveDetailTicket(item.ticket_number);
                },
                item.stage_history.map((h) => ({
                  actorName: h.actorName,
                  action: h.action,
                  toStage: h.toStage,
                  timestamp: h.timestamp,
                })),
              )
            : null;
          return (
            <EntityInspector
              inspection={inspection}
              onClose={() => setActiveInspectTicket(null)}
            />
          );
        })()
      )}

      {activeDetailTicket && (
        <PermissionDetailPanel
          ticket={activeDetailTicket}
          onClose={() => setActiveDetailTicket(null)}
          onActionComplete={() => {
            fetchPermissions();
          }}
        />
      )}
    </div>

    {pendingAction && (
      <ConfirmDialog
        open
        onClose={() => setPendingAction(null)}
        title={`Confirm ${pendingAction.action.toLowerCase()}`}
        body={`Confirm ${pendingAction.action.toLowerCase()} ${
          pendingAction.bulk
            ? `${selectedTickets.size} selected ticket(s)`
            : `ticket ${pendingAction.ticket}`
        }. This mutates permission state.`}
        confirmText={pendingAction.bulk ? "Confirm bulk action" : "Confirm action"}
        onConfirm={() => void executePendingAction()}
      />
    )}
    </>
  );
}

export default PermissionList;
