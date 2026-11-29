"use client";

import React from "react";

export interface InspectorItem {
  id: string;
  title: string;
  subtitle: string;
  status: string;
  timestamp: string;
  details?: Record<string, unknown>;
}

interface GlobalEntityInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  item: InspectorItem | null;
  /** Approver actions. When absent (e.g. the student's own hub), the footer
   *  renders a real "Open full view" link to the item's canonical page
   *  instead of simulated approve/reject buttons. */
  onApprove?: (id: string) => void;
  onReject?: (id: string, reason: string) => void;
  /** Canonical deep link for read-only consumers (e.g. a student viewing
   *  their own pass). When no approve/reject callbacks are provided, the
   *  footer renders a real link here instead of decorative buttons. */
  itemHref?: string;
  itemHrefLabel?: string;
}

function statusTone(status: string): string {
  const s = status.toUpperCase();
  if (s.startsWith("APPROVED") || s === "ACTIVE" || s.startsWith("GRAD"))
    return "bg-action-success/10 text-action-success";
  if (s.includes("PENDING") || s.includes("SUBMIT") || s.includes("WAITING"))
    return "bg-action-warning/10 text-action-warning";
  if (s.includes("REJECT") || s.includes("EXPIRE") || s.includes("CANCEL"))
    return "bg-action-danger/10 text-action-danger";
  return "bg-bg-elevated text-text-secondary";
}

export function GlobalEntityInspector({
  isOpen,
  onClose,
  item,
  onApprove,
  onReject,
  itemHref,
  itemHrefLabel = "Open full view",
}: GlobalEntityInspectorProps) {
  const [rejectReason, setRejectReason] = React.useState("");
  const [rejecting, setRejecting] = React.useState(false);

  // Reset reject-state as props change — keyed, not effect-synced.
  const itemKey = isOpen ? item?.id ?? null : null;
  const [prevKey, setPrevKey] = React.useState<string | null>(null);
  if (itemKey !== prevKey) {
    setPrevKey(itemKey);
    setRejecting(false);
    setRejectReason("");
  }

  if (!isOpen || !item) return null;

  const detailRows = Object.entries(item.details ?? {})
    .filter(([, v]) => v !== null && v !== undefined && String(v) !== "");
  const isApprover = Boolean(onApprove || onReject);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel: Right on desktop, full on mobile */}
      <div
        className="relative w-full lg:w-[520px] bg-bg-surface h-full shadow-2xl flex flex-col z-10"
        role="region"
      >
        {/* Header */}
        <div className="p-4 border-b border-border bg-bg-elevated/50 flex items-center justify-between">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-action-primary">
              Entity Detail
            </span>
            <h2 className="text-lg font-bold text-text-primary">{item.title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail panel"
            className="p-2 text-text-muted hover:text-text-primary rounded-lg hover:bg-bg-elevated min-h-[44px] min-w-[44px] flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="bg-bg-elevated/30 border border-border rounded-xl p-4">
            <div className="text-xs text-text-muted font-medium">Context</div>
            <div className="text-sm font-semibold text-text-primary mt-0.5">
              {item.subtitle}
            </div>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-text-muted">Current Status</span>
              <span
                className={`px-2.5 py-0.5 text-xs font-bold rounded-full ${statusTone(item.status)}`}
              >
                {item.status}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-text-muted">As of</span>
              <span className="text-xs font-medium text-text-primary">
                {item.timestamp}
              </span>
            </div>
          </div>

          {detailRows.length > 0 && (
            <div>
              <h3 className="text-sm font-bold text-text-primary mb-2">Details</h3>
              <div className="border border-border rounded-xl divide-y divide-border">
                {detailRows.map(([k, v]) => (
                  <div
                    key={k}
                    className="px-4 py-2.5 flex items-center justify-between gap-4"
                  >
                    <span className="text-xs text-text-muted capitalize">
                      {k.replace(/_/g, " ")}
                    </span>
                    <span className="text-xs font-medium text-text-primary text-right">
                      {String(v)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isApprover && rejecting && (
            <div className="bg-action-danger/5 border border-action-danger/20 rounded-xl p-4 space-y-3">
              <label
                className="block text-xs font-bold text-action-danger"
                htmlFor="reject-reason"
              >
                Rejection Reason
              </label>
              <textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Enter specific reason for rejection..."
                className="w-full p-2.5 text-xs border border-action-danger/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-action-danger bg-bg-surface"
                rows={3}
              />
              <div className="flex space-x-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onReject) onReject(item.id, rejectReason);
                    setRejecting(false);
                    onClose();
                  }}
                  className="flex-1 py-2 bg-action-danger text-white rounded-lg text-xs font-bold hover:opacity-90 min-h-[44px]"
                >
                  Confirm Rejection
                </button>
                <button
                  type="button"
                  onClick={() => setRejecting(false)}
                  className="px-3 py-2 bg-bg-elevated text-text-primary rounded-lg text-xs font-semibold min-h-[44px]"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {!rejecting &&
          (isApprover ? (
            <div className="p-4 border-t border-border bg-bg-elevated/50 flex items-center space-x-3 pb-[env(safe-area-inset-bottom)]">
              <button
                type="button"
                onClick={() => {
                  if (onApprove) onApprove(item.id);
                  onClose();
                }}
                className="flex-1 py-3 bg-action-success text-white rounded-xl text-sm font-bold hover:opacity-90 transition-colors min-h-[44px]"
              >
                Approve Request
              </button>
              <button
                type="button"
                onClick={() => setRejecting(true)}
                className="flex-1 py-3 bg-action-danger text-white rounded-xl text-sm font-bold hover:opacity-90 transition-colors min-h-[44px]"
              >
                Reject...
              </button>
            </div>
          ) : itemHref ? (
            <div className="p-4 border-t border-border bg-bg-elevated/50 flex items-center space-x-3 pb-[env(safe-area-inset-bottom)]">
              <a
                href={itemHref}
                className="flex-1 py-3 bg-action-primary text-white rounded-xl text-sm font-bold hover:opacity-90 transition-colors min-h-[44px] text-center"
              >
                {itemHrefLabel}
              </a>
            </div>
          ) : null)}
      </div>
    </div>
  );
}
