"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, X, ArrowUpRight, Keyboard, Loader2 } from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import { usePrincipalRetention } from "@/stores/principalRetentionStore";
import { SlaBadge } from "@/components/approver/SlaBadge";
import { useUIStore } from "@/stores/uiStore";
import { invalidateApiCache } from "@/hooks/useApiResource";

interface PermissionItem {
  id: string;
  ticket_number: string;
  workflow_type: string;
  reason: string | null;
  current_stage: string;
  status: string;
  sla_deadline: string | null;
  created_at: string;
  student: { name: string; student_details?: { roll?: string } | null } | null;
}

interface PermissionsResponse {
  success: boolean;
  data: PermissionItem[];
}

export function FocusMode({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { data, loading, refresh } = useApiResource<PermissionsResponse>(
    open
      ? "/api/permissions?stage=principal&status=PENDING,ESCALATED"
      : null,
    { ttlMs: 5_000 }
  );
  const addToast = useUIStore((s) => s.success);
  const errorToast = useUIStore((s) => s.error);
  const recordWin = usePrincipalRetention((s) => s.recordWin);
  const sessionDecisions = usePrincipalRetention((s) => s.sessionDecisions);

  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);

  const items = Array.isArray(data?.data) ? data.data : [];
  const [localItems, setLocalItems] = useState<PermissionItem[] | null>(null);
  const [optimisticPending, setOptimisticPending] = useState(false);
  const prevItemsRef = useRef<PermissionItem[] | null>(null);

  // Use local optimistic state when available, otherwise fall back to API data
  const effectiveItems: PermissionItem[] = localItems ?? items;
  const current = effectiveItems[index] ?? null;
  const total = effectiveItems.length;
  const remaining = Math.max(0, total - index);

  // Clamp index when items shrink
  useEffect(() => {
    if (index >= total && total > 0) setIndex(total - 1);
    if (total === 0) setIndex(0);
  }, [total, index]);

  // Reset index when the panel opens
  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const decide = useCallback(
    async (action: "APPROVE" | "REJECT" | "ESCALATE") => {
      if (!current || busy) return;
      setBusy(true);

      // Save pre-mutation state for rollback
      prevItemsRef.current = effectiveItems;

      // Optimistic local update: remove the current ticket from the list
      // and advance to the next item immediately
      const currentId = current.id;
      const currentOutcome: "APPROVED" | "REJECTED" | "ESCALATED" =
        action === "APPROVE" ? "APPROVED"
        : action === "REJECT" ? "REJECTED"
        : "ESCALATED";

      setOptimisticPending(true);
      setLocalItems(effectiveItems.filter((i) => i.id !== currentId));

      try {
        const res = await fetch(`/api/permissions/${current.ticket_number}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...getAuthHeaders(),
          },
          body: JSON.stringify({ action }),
        });
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          const err = new Error(j?.error?.message ?? `HTTP ${res.status}`);
          // Rollback: restore the pre-mutation list
          setLocalItems(prevItemsRef.current);
          throw err;
        }
        invalidateApiCache(["/api/permissions", "/api/principal/dashboard", "/api/admin/overview"]);
        recordWin({
          ticket: current.ticket_number,
          outcome: currentOutcome,
          subject: current.student?.name ?? current.ticket_number,
          at: new Date().toISOString(),
          unblockedCount: 1,
          responseMs: Date.now() - new Date(current.created_at).getTime(),
        });
        addToast(
          `${action === "APPROVE" ? "Approved" : action === "REJECT" ? "Rejected" : "Escalated"} ${current.ticket_number}`
        );
        // Sync with server and clear local override
        setLocalItems(null);
        await refresh();
      } catch (err: unknown) {
        errorToast(err instanceof Error ? err.message : "Action failed");
      } finally {
        setOptimisticPending(false);
        setBusy(false);
      }
    },
    [current, busy, refresh, recordWin, addToast, errorToast, effectiveItems]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      // Guard: don't fire when typing in an input, textarea, or contentEditable
      const target = e.target as HTMLElement;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || target?.isContentEditable) return;

      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (busy) return;
      if (e.key === " " || e.key.toLowerCase() === "a") {
        e.preventDefault();
        decide("APPROVE");
      } else if (e.key.toLowerCase() === "x") {
        decide("REJECT");
      } else if (e.key.toLowerCase() === "e") {
        decide("ESCALATE");
      } else if (e.key === "ArrowRight") {
        setIndex((i) => Math.min(i + 1, total - 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, decide, onClose, total]);

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex flex-col bg-bg-base"
      >
        {/* Top bar */}
        <header className="surface-card flex shrink-0 items-center justify-between bg-bg-surface px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-md text-text-secondary hover:bg-bg-elevated"
              aria-label="Exit focus mode"
            >
              <X className="size-4" />
            </button>
            <div>
              <p className="text-sm font-semibold text-text-primary">
                Focus mode
              </p>
              <p className="text-xs text-text-muted">
                {remaining > 0 ? `${remaining} of ${total} remaining` : "Queue clear"}
                {sessionDecisions > 0 && ` · ${sessionDecisions} this session`}
              </p>
            </div>
          </div>
          <div className="hidden items-center gap-2 text-xs text-text-muted sm:flex">
            <Keyboard className="size-4" />
            <kbd className="surface-card px-1.5 py-0.5">Space</kbd>
            approve
            <kbd className="surface-card px-1.5 py-0.5">X</kbd>
            reject
            <kbd className="surface-card px-1.5 py-0.5">E</kbd>
            escalate
            <kbd className="surface-card px-1.5 py-0.5">Esc</kbd>
            exit
          </div>
        </header>

        {/* Progress bar */}
        <div className="h-1 shrink-0 bg-bg-elevated">
          <div
            className="h-full bg-action-primary transition-[width] duration-500"
            style={{ width: total > 0 ? `${(index / total) * 100}%` : "0%" }}
          />
        </div>

        {/* Ticket */}
        <main className="flex flex-1 items-center justify-center overflow-y-auto p-4">
          <div className="w-full max-w-2xl">
            {loading && !current ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="size-4 animate-spin text-text-muted" />
              </div>
            ) : !current ? (
              <div className="surface-card bg-action-primary/5 p-8 text-center">
                <Check className="mx-auto size-4 text-action-primary" />
                <p className="mt-3 text-lg font-semibold text-text-primary">
                  Queue is clear
                </p>
                <p className="mt-1 text-sm text-text-muted">
                  {sessionDecisions > 0
                    ? `You cleared ${sessionDecisions} item${sessionDecisions === 1 ? "" : "s"} this session.`
                    : "Nothing waiting for you."}
                </p>
              </div>
            ) : (
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="surface-card bg-bg-surface p-5 sm:p-6"
              >
                <header className="mb-4 flex items-start justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-text-muted">
                      {current.workflow_type} · {current.current_stage}
                    </p>
                    <p className="text-lg font-semibold text-text-primary">
                      {current.student?.name ?? "Unknown"}
                    </p>
                    <p className="text-xs text-text-muted">
                      {current.student?.student_details?.roll ?? "—"} · {current.ticket_number}
                    </p>
                  </div>
                  {current.sla_deadline && (
                    <SlaBadge slaDeadline={current.sla_deadline} status={current.status} />
                  )}
                </header>

                <div className="space-y-2">
                  <p className="text-sm text-text-secondary">
                    {current.reason ?? current.workflow_type}
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    disabled={busy}
                    onClick={() => decide("APPROVE")}
                    className="surface-card flex min-h-11 items-center justify-center gap-2 bg-action-primary px-4 py-3 text-sm font-medium text-white transition disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                    Approve
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => decide("REJECT")}
                    className="surface-card flex min-h-11 items-center justify-center gap-2 bg-action-danger/5 px-4 py-3 text-sm font-medium text-action-danger transition disabled:opacity-50"
                  >
                    <X className="size-4" />
                    Reject
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => decide("ESCALATE")}
                    className="surface-card flex min-h-11 items-center justify-center gap-2 bg-bg-surface px-4 py-3 text-sm font-medium text-text-primary transition disabled:opacity-50"
                  >
                    <ArrowUpRight className="size-4" />
                    Escalate
                  </button>
                </div>
              </motion.div>
            )}
          </div>
        </main>
      </motion.div>
    </AnimatePresence>
  );
}
