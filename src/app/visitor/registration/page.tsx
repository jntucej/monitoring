"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { useAuthStore } from "@/stores/authStore";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { displayId } from "@/lib/utils";
import Link from "next/link";
import { Loader2, UserCheck, AlertTriangle, ArrowRight, ShieldCheck, HelpCircle } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { HelpTip } from "@/components/ui/help-tip";

/* response shapes */

interface RegistrationSlice {
  name: string | null;
  uniqueId: string | null;
  role: string | null;
  status: string | null;
}

interface HostSlice {
  name: string | null;
  uniqueId: string | null;
  role: string | null;
}

interface ApprovalSlice {
  state: "ACTIVE" | "COMPLETED" | "NONE";
  checkedInAt: string | null;
  checkedOutAt?: string | null;
  purpose: string | null;
}

interface VisitorsMineResponse {
  success: boolean;
  data: {
    logs: unknown[];
    active: { status: string; log: unknown } | null;
    lastCompleted: unknown | null;
    registration: RegistrationSlice;
    hostInfo: HostSlice;
    approvalStatus: ApprovalSlice;
    checkInOut: { checkedInAt: string | null; checkedOutAt: string | null; durationMinutes: number | null };
    visitDetails: { purpose: string | null; hostName: string | null; checkedInAt: string | null; checkedOutAt: string | null; status: string | null };
    request: { requestedAt: string | null; purpose: string | null; hostName: string | null; state: string };
    history: unknown[];
  };
}

function VisitorRegistrationInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "visitor") as Role;
  const tier = getRoleTier(role);

  const {
    data,
    loading,
    error,
    refresh,
  } = useApiResource<VisitorsMineResponse>("/api/visitors/mine", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !data;
  const reg = data?.data?.registration;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 md:px-6 min-w-0">
      {/* Back link */}
      <Link
        href="/visitor"
        className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        <ArrowRight className="size-3.5 rotate-180" /> Back to Visitor Portal
      </Link>

      {/* Page toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-white">Registration</h1>
          <p className="mt-1 text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Campus Visitor"
        purpose="Verify identity credentials, visitor registration number, and profile metadata."
        contextLabel="Identity & Registration"
        statusTone={reg?.status === "active" || reg?.status === "ACTIVE" ? "ok" : "info"}
        statusPill={reg?.status ? `Status: ${reg.status}` : "Registered"}
        statusSummary={
          reg?.uniqueId
            ? `Visitor ID ${reg.uniqueId} is verified on record for campus security checks.`
            : "Review and verify your registered visitor credentials before entering campus."
        }
        primaryAction={{ label: "Visit & Check-In", href: "/visitor/visit" }}
        secondaryAction={{ label: "Visit History", href: "/visitor/history" }}
      />

      {error && (
        <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">Registration data unavailable: {error}</span>
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      <WidgetBoundary title="Registration">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-action-success shrink-0" />
              <span className="text-sm font-semibold text-white truncate">Your registration</span>
              <HelpTip text="Registration records are maintained in compliance with campus security regulations." />
            </div>
            <span className="text-xs text-text-muted shrink-0">
              {data?.data?.logs?.length ?? 0} visit(s) on record
            </span>
          </div>
          {busy ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" /> Loading registration…
            </div>
          ) : (
            <div className="p-4 min-w-0 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 min-w-0">
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Name</p>
                    <HelpTip text="Official full name associated with your identity ID." />
                  </div>
                  <p className="mt-1 text-base font-semibold text-text-primary">
                    {reg?.name ?? (user?.name ?? "—")}
                  </p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Visitor ID</p>
                    <HelpTip text="Unique identifier scanned at gate barriers." />
                  </div>
                  <p className="mt-1 text-base font-mono text-action-info">
                    {reg?.uniqueId ?? displayId(user?.id, "—")}
                  </p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Account</p>
                    <HelpTip text="Indicates active permission to be granted campus entry." />
                  </div>
                  <p className="mt-1 text-base font-bold text-action-success">{reg?.status ?? "—"}</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-text-muted uppercase tracking-wide">Role</p>
                    <HelpTip text="Assigned clearance tier in the gate access control matrix." />
                  </div>
                  <p className="mt-1 text-base font-bold text-action-warning">{reg?.role ?? "visitor"}</p>
                </div>
              </div>
              <p className="text-xs text-text-muted">
                Your registration is linked to {user?.email ?? "your account"}. Contact your host
                or the campus security desk if your visitor ID is missing or incorrect.
              </p>
            </div>
          )}
        </div>
      </WidgetBoundary>
      <DrillDownNav links={ [
  { href: "/visitor", label: "Home" },
] } />

    </div>
  );
}

export default function VisitorRegistrationPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <VisitorRegistrationInner />
    </Suspense>
  );
}
