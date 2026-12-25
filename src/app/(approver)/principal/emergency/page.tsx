"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { ScopedLockdownPanel } from "@/components/principal/ScopedLockdownPanel";
import { LockdownCommandCenter } from "@/components/principal/LockdownCommandCenter";
import { SmartTextRef } from "@/components/nav/SmartTextRef";
import { formatDateTime } from "@/lib/utils";
import Link from "next/link";
import type { EmergencyCommandRow } from "@/lib/institutional/emergency";

const STATE_COLOR: Record<string, string> = {
  NORMAL: "bg-action-success/10 text-action-success",
  ELEVATED: "bg-action-warning/10 text-action-warning",
  CRITICAL: "bg-action-warning/20 text-action-warning",
  EMERGENCY: "bg-action-danger/10 text-action-danger",
  LOCKDOWN: "bg-action-danger/20 text-action-danger",
};

/**
 * /principal/emergency — the command plane. Each emergency command record
 * links to a dedicated detail page with full context, no drawers.
 */
export default function EmergencyPage() {
  const { data, loading } = useApiResource<{ success: boolean; data: { currentState: string; commands: EmergencyCommandRow[] } }>(
    "/api/principal/emergency",
    { ttlMs: 10_000, enabled: true },
  );
  const state = data?.data?.currentState ?? "NORMAL";
  const commands = data?.data?.commands ?? [];
  return (
    <div className="space-y-4">
      <PageHeader title="Emergency Command" subtitle="The command plane — bypasses normal workflows, never bypasses authorization + audit" />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Emergency command plane bypassing standard workflows with strict authorization and audit guarantees"
        why="Direct executive intervention overrides standard approval chains during active perimeter lockdowns, evacuations, or security crises."
        contextLabel="Emergency Command Plane"
        statusSummary="Direct perimeter lockdown controls, instant student recall directives, and campus-wide alerts."
        severity="critical"
        primaryAction={{ label: "Security Incidents", href: "/principal/operations/incidents" }}
        secondaryAction={{ label: "Campus Gates", href: "/principal/operations/gates" }}
      />
      {loading && <Loading />}
      {!loading && (
        <>
          <div className={"surface-card p-4 flex items-center justify-between " + (STATE_COLOR[state] ?? "bg-surface-1")}>
            <div>
              <p className="text-xs font-medium text-text-muted">Current institutional state</p>
              <p className="text-2xl font-semibold">{state}</p>
            </div>
            <p className="text-xs text-text-muted">{commands.length} command{commands.length === 1 ? "" : "s"} on record · open any for full detail</p>
          </div>

          {/* Scoped Lockdown Builder + Approval/Lift console (Principal surface).
              The Admin page can *initiate* + *monitor* lockdowns; only the
              Principal can approve pending requests and lift active ones. */}
          <ScopedLockdownPanel />
          {/* Full-context command center: when each scope was locked, elapsed +
              auto-expiry, Inside/Outside affected split, live blocked-scan
              attempts (who tried to cross, how many times, which gate) and the
              unacknowledged-alert badge. Read-only telemetry. */}
          <LockdownCommandCenter />
          {commands.length === 0 && <EmptyState title="No emergency commands" description="The command plane is at rest." />}
          <div className="space-y-2">
            {commands.map((c) => (
              <Link
                key={c.id}
                href={`/principal/emergency/${c.id}`}
                className="surface-card p-4 block hover:bg-bg-surface/60 transition-colors"
              >
                <header className="flex items-center justify-between">
                  <h2 className="text-sm font-medium text-text-primary">{c.state}</h2>
                  <span className={"rounded px-1.5 py-0.5 text-[10px] font-medium " + (STATE_COLOR[c.state] ?? "bg-surface-1")}>{c.review_status}</span>
                </header>
                <p className="mt-1 text-xs text-text-muted">
                  <SmartTextRef text={c.reason} currentPath="/principal/emergency" />
                </p>
                <p className="mt-1 text-xs text-text-muted">
                  {c.actor_role} · {formatDateTime(c.created_at)}
                  {c.scopes.length ? ` · ${c.scopes.join(", ")}` : ""}
                </p>
              </Link>
            ))}
          </div>
        </>
      )}

      <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</div>
  );
}
