"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PermissionList } from "@/components/approver/PermissionList";
import { useAuthStore } from "@/stores/authStore";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import { AuthGuard } from "@/components/shared/AuthGuard";
import {
  useEntityInspector,
  EntityInspectorPanel,
} from "@/components/shared/useEntityInspector";
import { buildHostelGateOccupancyInspection } from "@/lib/role-registers/hostelInspections";
import {
  Building2,
  Inbox,
  MoonStar,
  Users,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { gatePresenceInspection } from "@/components/approver/wardenConsoleModels";
import { StatCard } from "@/components/shared/StatCard";

/* ── response shapes (mirror the route handlers — all read-only) ── */

interface PermissionsResponse {
  success: boolean;
  data: Array<{
    id: string;
    ticket_number: string;
    workflow_type: string;
    current_stage: string;
    status: string;
    sla_deadline?: string | null;
    student?: {
      name: string;
      student_details?: { roll?: string; hostel_block?: string } | null;
    } | null;
  }>;
  total?: number;
}

interface PresenceMatrixData {
  gates: Array<{
    id: string;
    name: string;
    code: string;
    audience: string;
    type: string;
  }>;
  roles: string[];
  matrix: Record<string, Record<string, number>>;
  lastUpdated: string;
}

interface PresenceMatrixResponse {
  success: boolean;
  data: PresenceMatrixData;
}

/* ── building blocks ── */

function EmptyState({ message }: { message: string }) {
  return (
    <div className="surface-card bg-bg-elevated/30 p-8 text-center text-sm text-text-muted">
      {message}
    </div>
  );
}

function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2">
      <span className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        {message}
      </span>
      <button
        onClick={onRetry}
        className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20"
      >
        Retry
      </button>
    </div>
  );
}

function curfewState(): { active: boolean; label: string; detail: string } {
  const now = new Date();
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = 21 * 60 + 30; // 21:30
  const end = 6 * 60; // 06:00
  const active = minutes >= start || minutes < end;
  return {
    active,
    label: active ? "In Effect" : "Not Active",
    detail: active
      ? "Curfew window 21:30 – 06:00 · students must be on campus"
      : "Window opens at 21:30 · night entry restricted",
  };
}

/* ── main content ── */

function HostelPermissionsInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "caretaker") as Role;
  const isCaretaker = role === "caretaker";
  const curfew = curfewState();
  const { inspection, inspect, closeInspection } = useEntityInspector();

  // Pending hostel outpasses at the caller's own stage (server filters by role
  // via assigned_to_me → STAGES_BY_ROLE; admin/sysadmin see the whole queue).
  const permissionsUrl =
    "/api/permissions?workflow_type=hostel&status=PENDING&assigned_to_me=true";
  const {
    data: permissions,
    loading: permLoading,
    error: permError,
    refresh: refreshPerms,
  } = useApiResource<PermissionsResponse>(permissionsUrl, {
    ttlMs: 30_000,
  });

  // Gate × role presence matrix (live occupancy heatmap source).
  const {
    data: presence,
    loading: presenceLoading,
    error: presenceError,
    refresh: refreshPresence,
  } = useApiResource<PresenceMatrixResponse>("/api/occupancy/presence-matrix", {
    ttlMs: 30_000,
  });

  const refresh = useCallback(async () => {
    clearCache();
    await Promise.all([refreshPerms(), refreshPresence()]);
  }, [refreshPerms, refreshPresence]);

  usePolling(refresh, { intervalMs: 30_000, enabled: !!user });

  const pendingRows = permissions?.data ?? [];
  const pendingCount = permissions?.total ?? pendingRows.length;
  const slaBreached = pendingRows.filter(
    (r) => r.sla_deadline && new Date(r.sla_deadline).getTime() < Date.now(),
  ).length;

  const matrix = presence?.data?.matrix ?? {};
  const gates = presence?.data?.gates ?? [];
  const roles = presence?.data?.roles ?? [];
  const studentsInside = gates.reduce(
    (sum, g) => sum + (matrix[g.id]?.student ?? 0),
    0,
  );

  const inspectGate = (g: PresenceMatrixData["gates"][number]) => {
    inspect(
      gatePresenceInspection({
        id: g.id,
        name: g.name,
        code: g.code,
        audience: g.audience,
        type: g.type,
        onCampus: Object.values(matrix[g.id] ?? {}).reduce((a, b) => a + b, 0),
      }),
    );
  };

  return (
    <div className="mx-auto max-w-7xl w-full min-w-0 overflow-x-hidden space-y-6 px-4 py-6 md:px-6">
      {/* header */}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="mt-1 text-sm text-text-muted">
            Signed in as{" "}
            <span className="font-medium capitalize text-text-secondary">
              {role.replace(/_/g, " ")}
            </span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Hostel Approver"
        purpose="Review hostel outpass and leave requests, monitor gate presence, and enforce curfew adherence"
        why="Hostel permissions gate physical campus exits and enforce curfew accountability for resident safety."
        contextLabel={`Hostel Permissions & Presence · ${curfew.label}`}
        statusSummary={
          pendingCount > 0
            ? `${pendingCount} pending hostel outpass request${pendingCount === 1 ? "" : "s"} at your stage.${slaBreached > 0 ? ` ${slaBreached} past SLA deadline.` : ""}`
            : "No pending hostel passes at your review stage. Monitoring gate occupancy and curfew status."
        }
        severity={slaBreached > 0 ? "warn" : pendingCount > 0 ? "info" : "ok"}
        primaryAction={
          isCaretaker
            ? { label: "Caretaker Console", href: "/caretaker" }
            : {
                label: "Curfew Oversight",
                href: "/deputy-warden/curfew-oversight",
              }
        }
        secondaryActions={
          isCaretaker
            ? [
                { label: "Residents", href: "/caretaker/students" },
                { label: "Maintenance", href: "/caretaker/maintenance" },
              ]
            : [
                {
                  label: "Gate Movement",
                  href: "/deputy-warden/gate-movement",
                },
                {
                  label: "Daily Overview",
                  href: "/deputy-warden/daily-overview",
                },
              ]
        }
      />

      {/* error banners — presence matrix may 403 for hostel roles; render gracefully */}
      {presenceError && (
        <ErrorBanner
          message={`Hostel occupancy loading failed (${presenceError}) — the live presence matrix needs role access; other data below still works.`}
          onRetry={() => void refreshPresence()}
        />
      )}
      {permError && (
        <ErrorBanner
          message={`Hostel pass queue loading failed: ${permError}`}
          onRetry={() => void refreshPerms()}
        />
      )}

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          className="surface-card bg-bg-base p-4 flex flex-col gap-2 cursor-pointer hover:bg-bg-elevated/30 transition-colors"
          onClick={() => gates.length > 0 && inspectGate(gates[0])}
        >
          <div className="flex items-center gap-2 text-text-muted">
            <Users className="w-4 h-4 shrink-0" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Students On Campus
            </span>
          </div>
          {presenceLoading && !presence ? (
            <Loader2 className="w-5 h-5 animate-spin text-text-muted" />
          ) : presenceError ? (
            <p className="text-2xl font-bold text-text-muted">—</p>
          ) : presence && gates.length > 0 ? (
            <p className="text-2xl font-bold text-action-success">{studentsInside}</p>
          ) : (
            <p className="text-2xl font-bold text-text-muted">—</p>
          )}
          <p className="text-xs text-text-muted">
            {presenceError
              ? "Presence matrix unavailable — use retry above"
              : presence && gates.length > 0
                ? `Live across ${gates.length} gates · updated ${new Date(presence.data.lastUpdated).toLocaleTimeString()}`
                : "No gates are reporting live presence yet"}
          </p>
        </div>
        <StatCard
          icon={Inbox}
          label="Pending Hostel Passes"
          value={permError ? "—" : pendingCount}
          sub={permError ? "Queue load failed — use retry above" : `At your stage (${role})`}
          accent="text-action-info"
          loading={permLoading && !permissions}
        />
        <StatCard
          icon={AlertTriangle}
          label="SLA Breached"
          value={permError ? "—" : slaBreached}
          sub={permError ? "Queue load failed — use retry above" : "Passes past their 48h approval deadline"}
          accent="text-action-warning"
          loading={permLoading && !permissions}
        />
        <StatCard
          icon={MoonStar}
          label="Curfew"
          value={curfew.label}
          sub={curfew.detail}
          accent={curfew.active ? "text-unit-c" : "text-action-success"}
        />
      </div>

      {/* occupancy heatmap — gate × role matrix */}
      <WidgetBoundary title="Hostel Occupancy">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden">
          <div className="surface-card px-4 py-3 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-action-success" />
            <h2 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
              Live Gate Occupancy
            </h2>
            {presence?.data && (
              <span className="ml-auto text-xs text-text-muted">
                updated{" "}
                {new Date(presence.data.lastUpdated).toLocaleTimeString()}
              </span>
            )}
          </div>
          {presenceLoading && !presence ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading occupancy…
            </div>
          ) : presenceError ? (
            <div className="surface-card bg-amber-500/10 p-4 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Live occupancy unavailable ({presenceError}).
              </span>
              <button
                onClick={() => void refreshPresence()}
                className="surface-card px-3 py-1 text-xs font-semibold hover:bg-amber-500/20"
              >
                Retry
              </button>
            </div>
          ) : presence && gates.length > 0 ? (
            <div className="overflow-x-auto min-w-0">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wide">
                    <th className="text-left px-4 py-3">Gate</th>
                    {roles.map((r) => (
                      <th key={r} className="text-right px-4 py-3 capitalize">
                        {r}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {gates.map((g) => {
                    const row = matrix[g.id] ?? {};
                    const total = Object.values(row).reduce((a, b) => a + b, 0);
                    const gateRecord = {
                      id: g.id,
                      name: g.name,
                      code: g.code,
                      audience: g.audience,
                      type: g.type,
                      totalOnCampus: total,
                      roleCounts: row,
                    };
                    return (
                      <tr
                        key={g.id}
                        onClick={() =>
                          inspect(
                            buildHostelGateOccupancyInspection(gateRecord),
                          )
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            inspect(
                              buildHostelGateOccupancyInspection(gateRecord),
                            );
                          }
                        }}
                        tabIndex={0}
                        role="button"
                        aria-label={`Inspect gate ${g.name}`}
                        className="hover:bg-bg-elevated/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
                      >
                        <td className="px-4 py-3 text-white font-medium">
                          {g.name}
                          <span className="ml-2 text-xs text-text-muted font-mono">
                            {g.code}
                          </span>
                        </td>
                        {roles.map((r) => (
                          <td
                            key={r}
                            className={`px-4 py-3 text-right font-mono text-xs ${
                              row[r] > 0
                                ? "text-action-success"
                                : "text-text-muted"
                            }`}
                          >
                            {row[r] ?? 0}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right font-mono text-xs text-text-muted">
                          {total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message="No gates are reporting live presence yet. Configure gates to see live occupancy." />
          )}
        </div>
      </WidgetBoundary>

      {/* pending hostel passes */}
      <WidgetBoundary title="Hostel Pass Queue">
        <PermissionList
          workflowType="hostel"
          title="Hostel Permissions"
          subtitle={`Pending hostel outpasses at stage “${role}” — approve, reject or escalate`}
          initialPermissions={pendingRows as never[]}
          fetchUrl={permissionsUrl}
        />
      </WidgetBoundary>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </div>
  );
}
export default function HostelPermissionsPage() {
  const role = useAuthStore((s) => s.user?.role);
  const isCaretakerForNav = role === "caretaker";
  return (
    <AuthGuard
      allowedRoles={[
        "principal",
        "hostel_manager",
        "deputy_warden",
        "caretaker",
        "admin",
        "sysadmin",
      ]}
    >
      <Suspense fallback={<PageLoading />}>
        <HostelPermissionsInner />
      </Suspense>
      <DrillDownNav
        links={
          isCaretakerForNav
            ? [
                { href: "/caretaker", label: "Complaint Queue" },
                { href: "/caretaker/students", label: "Residents" },
                { href: "/caretaker/roster", label: "Roster" },
                { href: "/caretaker/maintenance", label: "Maintenance" },
              ]
            : [
                { href: "/hostel", label: "Approvals" },
                { href: "/hostel/mess-and-config", label: "Mess & Config" },
                {
                  href: "/hostel/bridge-and-telemetry",
                  label: "Bridge & Telemetry",
                },
              ]
        }
      />
    </AuthGuard>
  );
}
