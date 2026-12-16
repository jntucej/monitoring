"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Bell, Clock, CheckCircle2, AlertTriangle } from "lucide-react";

interface LeaveItem {
  id: string;
  student_name: string;
  roll: string | null;
  hostel_block: string | null;
  from_ts: string;
  to_ts: string;
  status: string;
  reason: string;
  reason_type: string | null;
  active_today: boolean;
  needsAction: boolean;
  created_at: string;
}

interface LeavesResponse {
  items: LeaveItem[];
  total: number;
  activeToday: number;
  needsAction: number;
}

function HodLeavesInner() {
  const { data, loading, error } = useApiResource<LeavesResponse>(
    "/api/hod/leaves",
    { enabled: true }
  );
  const items = data?.items ?? [];
  const active = items.filter((i) => i.active_today && i.status !== "REJECTED");
  const pending = items.filter((i) => i.needsAction);

  const statusMeta: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: "Draft", cls: "bg-bg-elevated text-text-muted" },
    WARDEN_APPROVED: { label: "Warden approved", cls: "bg-blue-500/15 text-blue-500" },
    PARENT_ACKNOWLEDGED: { label: "Parent ack", cls: "bg-indigo-500/15 text-indigo-500" },
    GATE_ISSUED: { label: "Gate issued", cls: "bg-emerald-500/15 text-emerald-500" },
    USED: { label: "Used", cls: "bg-bg-elevated text-text-muted" },
    EXPIRED: { label: "Expired", cls: "bg-bg-elevated text-text-muted" },
    REJECTED: { label: "Rejected", cls: "bg-rose-500/15 text-rose-500" },
  };

  return (
    <WidgetBoundary title="Hostel Leave Requests — My Department">
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 min-w-0">
        <ContextSituationBar
          roleLabel="HOD"
          purpose="Track hostel-student leave in your department — who is away today and which requests are stuck in the approval chain."
          why="An absent hostel student with an approved leave is expected-absent; without this view the HOD treats every absence the same."
          contextLabel="Hostel Leave"
          statusSummary={`${active.length} active today · ${pending.length} need action`}
          severity={pending.length > 0 ? "warn" : "info"}
        />
        {error && (
          <div className="surface-card p-3 text-xs text-action-danger bg-rose-500/10">{error}</div>
        )}
        {loading && !data && <div className="surface-card p-6 text-center text-xs text-text-muted">Loading…</div>}
        {!loading && items.length === 0 && (
          <div className="surface-card p-6 text-center text-sm text-text-muted">
            <Bell className="w-6 h-6 mx-auto mb-2 text-text-muted" />
            No leave requests for your department.
          </div>
        )}
        {pending.length > 0 && (
          <div className="surface-card p-3 border-l-2 border-amber-500">
            <div className="text-xs font-semibold text-amber-600 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" /> {pending.length} request{pending.length === 1 ? "" : "s"} need warden/parent action
            </div>
            <p className="text-xs text-text-muted mt-1">Escalate to the warden of the hostel block if stuck &gt;24h.</p>
          </div>
        )}
        <div className="space-y-2">
          {items.map((i) => (
            <div key={i.id} className="surface-card p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium text-text-primary">
                  {i.student_name} <span className="text-text-muted">({i.roll})</span>
                </div>
                <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${(statusMeta[i.status] ?? statusMeta.DRAFT).cls}`}>
                  {(statusMeta[i.status] ?? statusMeta.DRAFT).label}
                </span>
              </div>
              <div className="text-xs text-text-muted mt-1 flex flex-wrap gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" />{i.from_ts} → {i.to_ts}</span>
                {i.hostel_block && <span>Hostel: {i.hostel_block}</span>}
                {i.reason_type && <span>Reason: {i.reason_type}</span>}
                {i.active_today && (
                  <span className="inline-flex items-center gap-1 text-amber-500">
                    <CheckCircle2 className="w-3 h-3" /> active today
                  </span>
                )}
              </div>
              {i.reason && <p className="text-xs text-text-secondary mt-1">{i.reason}</p>}
            </div>
          ))}
        </div>
      </div>
    </WidgetBoundary>
  );
}

export default function HodLeavesPage() {
  return (
    <AuthGuard allowedRoles={["hod", "admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <HodLeavesInner />
      </Suspense>
    </AuthGuard>
  );
}
