"use client";

import { Suspense, useState } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource, invalidateApiCache } from "@/hooks/useApiResource";
import { useToast } from "@/components/ui/toast";
import { useCallback } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";
import { Check, X, Clock, Loader2, Building2 } from "lucide-react";

interface LeaveItem {
  id: string;
  student_id: string;
  student_name: string;
  roll: string | null;
  hostel_block: string | null;
  from_ts: string;
  to_ts: string;
  status: string;
  reason: string;
  reason_type: string | null;
  created_at: string;
}

interface LeavesResponse {
  items: LeaveItem[];
  total: number;
  pending: number;
}

function DeputyWardenLeavesInner() {
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const [acting, setActing] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const { addToast } = useToast();

  const { data, loading, error, refresh } = useApiResource<LeavesResponse>(
    "/api/warden/leaves",
    { enabled: true }
  );
  const items = data?.items ?? [];
  const pending = items.filter((i) => i.status === "DRAFT");
  const list = tab === "pending" ? pending : items;

  async function act(id: string, action: "approve" | "reject") {
    setActing(id);
    const body: Record<string, unknown> = { leaveRequestId: id, action };
    if (action === "reject" && rejectReason.trim()) body.reason = rejectReason.trim();
    const res = await fetch("/api/warden/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    setActing(null);
    setRejectingId(null);
    setRejectReason("");
    if (!res.ok || json.success === false) {
      addToast({ message: json.error?.message ?? "Could not update", variant: "error" });
      return;
    }
    addToast({ message: action === "approve" ? "Approved" : "Rejected", variant: "success" });
    invalidateApiCache("/api/warden/leaves");
    refresh();
  }

  const statusMeta: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: "Awaiting warden", cls: "bg-amber-500/15 text-amber-500" },
    WARDEN_APPROVED: { label: "Warden approved", cls: "bg-blue-500/15 text-blue-500" },
    PARENT_ACKNOWLEDGED: { label: "Parent ack", cls: "bg-indigo-500/15 text-indigo-500" },
    GATE_ISSUED: { label: "Gate issued", cls: "bg-emerald-500/15 text-emerald-500" },
    USED: { label: "Used", cls: "bg-bg-elevated text-text-muted" },
    EXPIRED: { label: "Expired", cls: "bg-bg-elevated text-text-muted" },
    REJECTED: { label: "Rejected", cls: "bg-rose-500/15 text-rose-500" },
  };

  return (
    <WidgetBoundary title="Hostel Leave — Warden Approvals">
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="Deputy Warden"
          purpose="Approve or reject hostel-leave requests for your block. Your tap starts the parent→gate chain; without it the student's pass stays PENDING."
          why="Cron escalates DRAFT requests after 6h, but the warden tap is the first human checkpoint in the leave chain."
          contextLabel="Leave approvals"
          statusSummary={`${pending.length} pending · ${items.length} total`}
          severity={pending.length > 0 ? "warn" : "info"}
        />
        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10">{error}</div>
        )}
        {loading && !data && <div className="surface-card p-6 text-center text-xs text-text-muted">Loading…</div>}

        <div className="flex gap-2">
          <button onClick={() => setTab("pending")}
            className={`px-3 py-1.5 text-xs rounded ${tab === "pending" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"}`}>
            Pending ({pending.length})
          </button>
          <button onClick={() => setTab("all")}
            className={`px-3 py-1.5 text-xs rounded ${tab === "all" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"}`}>
            All ({items.length})
          </button>
        </div>

        {list.length === 0 && (
          <div className="surface-card p-6 text-center text-sm text-text-muted">
            No {tab === "pending" ? "pending" : ""}leave requests in your hostel block.
          </div>
        )}

        <div className="space-y-2">
          {list.map((i) => {
            const meta = statusMeta[i.status] ?? statusMeta.DRAFT;
            const isPending = i.status === "DRAFT";
            return (
              <div key={i.id} className="surface-card p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${meta.cls}`}>
                      {meta.label}
                    </span>
                    <span className="text-sm font-medium text-text-primary truncate">
                      {i.student_name} <span className="text-text-muted">({i.roll})</span>
                    </span>
                  </div>
                  {i.hostel_block && (
                    <span className="text-xs text-text-muted inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3" />{i.hostel_block}
                    </span>
                  )}
                </div>
                <div className="text-xs text-text-muted mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{i.from_ts} → {i.to_ts}</span>
                  {i.reason_type && <span>Reason: {i.reason_type}</span>}
                </div>
                {i.reason && <p className="text-xs text-text-secondary mt-1">{i.reason}</p>}

                {isPending && (
                  <div className="mt-3 border-t border-border pt-2">
                    {rejectingId === i.id ? (
                      <div className="space-y-2">
                        <input
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="Reject reason (optional, sent to student)"
                          className="w-full px-2 py-1.5 text-xs border rounded bg-bg-elevated"
                          autoFocus
                        />
                        <div className="flex gap-2">
                          <button onClick={() => act(i.id, "reject")} disabled={acting === i.id}
                            className="text-xs px-2.5 py-1 rounded bg-rose-500/15 text-rose-500 disabled:opacity-50 inline-flex items-center gap-1">
                            {acting === i.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <X className="w-3 h-3" />} Reject
                          </button>
                          <button onClick={() => setRejectingId(null)}
                            className="text-xs px-2.5 py-1 rounded bg-bg-elevated text-text-secondary">
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <button onClick={() => act(i.id, "approve")} disabled={acting === i.id}
                          className="text-xs px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-600 disabled:opacity-50 inline-flex items-center gap-1">
                          {acting === i.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />} Approve
                        </button>
                        <button onClick={() => setRejectingId(i.id)}
                          className="text-xs px-2.5 py-1 rounded bg-rose-500/10 text-rose-500">
                          Reject…
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default function DeputyWardenLeavesPage() {
  return (
    <AuthGuard allowedRoles={["deputy_warden", "hostel_manager", "admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <DeputyWardenLeavesInner />
      </Suspense>
    </AuthGuard>
  );
}
