"use client";

import { useEffect } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { useIamAccess } from "@/hooks/useIamAccess";
import { bindIdentityEvents } from "@/stores/identityStore";
import {
  IdentityPageHeader,
  IdentityStatCard,
  IdentityStatusBadge,
  IdentityErrorState,
  IdentityEmptyState,
} from "@/components/identity/identity-primitives";
import {
  Users,
  UserCheck,
  UserX,
  Clock,
  Link,
  Unlink,
  ShieldAlert,
  Download,
  Plus,
  KeyRound,
  Upload,
  Shield,
  KeySquare,
  ServerOff,
  ScrollText,
  Settings,
  ArrowRight,
} from "lucide-react";
import type { DashboardSummary, AuditEvent } from "@/lib/identity/types";
import type { IamPermission } from "@/lib/identity/iam-policy";

interface SecuritySignals {
  loginFailures: number;
  suspensions: number;
  sessionRevocations: number;
}

const SECTIONS: ReadonlyArray<{
  href: string;
  label: string;
  hint: string;
  icon: typeof Users;
  permission: IamPermission;
}> = [
  { href: "/identity/users", label: "Users", hint: "Directory and lifecycle", icon: Users, permission: "view_users" },
  { href: "/identity/provisioning", label: "Provisioning", hint: "Create and lifecycle actions", icon: UserCheck, permission: "provision_users" },
  { href: "/identity/imports", label: "Import & Sync", hint: "CSV batches and sync", icon: Upload, permission: "manage_imports" },
  { href: "/identity/roles", label: "Roles & Permissions", hint: "Role matrix", icon: Shield, permission: "manage_roles" },
  { href: "/identity/providers", label: "Identity Providers", hint: "Google / Keycloak", icon: KeySquare, permission: "view_providers" },
  { href: "/identity/sso", label: "SSO", hint: "Connection and matching", icon: ServerOff, permission: "manage_sso" },
  { href: "/identity/sessions", label: "Sessions & Devices", hint: "Active and revoked", icon: Clock, permission: "view_sessions" },
  { href: "/identity/audit", label: "Audit & Security", hint: "Append-only log", icon: ScrollText, permission: "view_audit" },
  { href: "/identity/settings", label: "Settings", hint: "Policies and retention", icon: Settings, permission: "manage_settings" },
];

export default function IdentityOverviewPage() {
  useEffect(() => bindIdentityEvents(), []);
  const { can } = useIamAccess();

  const summary = useIdentityApi<DashboardSummary>("/api/v1/identity/dashboard/summary");
  const security = useIdentityApi<SecuritySignals>("/api/v1/identity/dashboard/security");
  const activity = useIdentityApi<AuditEvent[]>("/api/v1/identity/dashboard/activity");

  const s = summary.data;

  if (summary.error) return <IdentityErrorState message={summary.error} onRetry={summary.reload} />;

  return (
    <div>
      <IdentityPageHeader
        title="Identity Overview"
        subtitle="Institutional users, SSO state, provisioning, and security signals — mock mode, no live IdP"
        actions={
          <div className="flex items-center gap-2">
            <a
              href="/identity/provisioning"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated"
            >
              <Plus className="w-3.5 h-3.5" /> Provision user
            </a>
            <a
              href="/identity/imports"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated"
            >
              <Download className="w-3.5 h-3.5" /> Import
            </a>
          </div>
        }
      />

      {s && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <IdentityStatCard
            label="Total users"
            value={s.totalUsers}
            delta="institutional accounts"
            icon={<Users className="w-4 h-4" />}
            onClick={() => (window.location.href = "/identity/users")}
          />
          <IdentityStatCard
            label="Active"
            value={s.activeUsers}
            tone="success"
            icon={<UserCheck className="w-4 h-4" />}
            onClick={() => (window.location.href = "/identity/users?status=active")}
          />
          <IdentityStatCard
            label="Inactive"
            value={s.inactiveUsers}
            tone="warn"
            icon={<UserX className="w-4 h-4" />}
            onClick={() => (window.location.href = "/identity/users?status=inactive")}
          />
          <IdentityStatCard
            label="Pending"
            value={s.pendingUsers}
            tone="info"
            icon={<Clock className="w-4 h-4" />}
            onClick={() => (window.location.href = "/identity/users?status=pending_approval")}
          />
          <IdentityStatCard
            label="Linked identities"
            value={s.linkedIdentities}
            tone="success"
            icon={<Link className="w-4 h-4" />}
            onClick={() =>
              (window.location.href = can("manage_sso") ? "/identity/sso" : "/identity/users")
            }
          />
          <IdentityStatCard
            label="Unlinked accounts"
            value={s.unlinkedAccounts}
            tone="warn"
            icon={<Unlink className="w-4 h-4" />}
            onClick={() =>
              (window.location.href = can("manage_sso") ? "/identity/sso" : "/identity/users")
            }
          />
          <IdentityStatCard
            label="Failed auth events"
            value={s.failedAuthEvents}
            tone={s.failedAuthEvents > 0 ? "danger" : "success"}
            icon={<ShieldAlert className="w-4 h-4" />}
            onClick={() => (window.location.href = "/identity/audit")}
          />
          <IdentityStatCard
            label="Auth mode"
            value="mock"
            delta="no live IdP connected"
            tone="info"
            icon={<KeyRound className="w-4 h-4" />}
          />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        {/* Recent activity */}
        <section className="lg:col-span-2 rounded-xl border border-border bg-bg-elevated p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">Recent activity</h2>
            <a href="/identity/audit" className="inline-flex items-center gap-1 text-[11px] text-action-primary hover:underline">
              Full audit log <ArrowRight className="w-3 h-3" />
            </a>
          </div>
          {activity.data && activity.data.length ? (
            <ol className="space-y-2">
              {activity.data.slice(0, 8).map((e) => (
                <li key={e.id}>
                  <a
                    href="/identity/audit"
                    className="flex items-center gap-3 text-sm rounded-md px-1 py-0.5 hover:bg-bg-surface"
                  >
                    <IdentityStatusBadge status={e.type === "login_failure" ? "failed" : "active"} />
                    <span className="flex-1 truncate">
                      <span className="text-text-secondary">{e.type.replace(/_/g, " ")}</span>{" "}
                      <span className="text-text-muted">· {e.targetId}</span>
                    </span>
                    <span className="text-[11px] text-text-muted tabular-nums">
                      {new Date(e.occurredAt).toLocaleTimeString()}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <IdentityEmptyState title="No recent activity" />
          )}
        </section>

        {/* Security signals */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="text-sm font-semibold mb-3">Security signals</h2>
          {security.data ? (
            <div className="space-y-2 text-sm">
              <SecurityRow
                label="Login failures"
                value={security.data.loginFailures}
                tone={security.data.loginFailures > 0 ? "danger" : "success"}
              />
              <SecurityRow
                label="Suspended accounts"
                value={security.data.suspensions}
                tone={security.data.suspensions > 0 ? "warn" : "success"}
              />
              <SecurityRow label="Session revocations" value={security.data.sessionRevocations} tone="info" />
            </div>
          ) : (
            <IdentityEmptyState title="No security data" />
          )}
        </section>
      </div>

      {/* Module navigation — the 10 IAM sections */}
      <section>
        <h2 className="text-sm font-semibold mb-3">Identity modules</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SECTIONS.filter((section) => can(section.permission)).map(({ href, label, hint, icon: Icon }) => (
            <a
              key={href}
              href={href}
              className="group flex items-center gap-3 rounded-xl border border-border bg-bg-elevated p-4 transition hover:border-action-primary/40 hover:ring-1 hover:ring-action-primary/20"
            >
              <span className="rounded-lg border border-border bg-bg-surface p-2 text-action-primary">
                <Icon className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-[11px] text-text-muted truncate">{hint}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-text-muted transition group-hover:translate-x-0.5 group-hover:text-action-primary" />
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}

function SecurityRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warn" | "danger" | "info";
}) {
  const color: Record<string, string> = {
    success: "text-emerald-400",
    warn: "text-amber-400",
    danger: "text-rose-400",
    info: "text-sky-400",
  };
  return (
    <div className="flex items-center justify-between border-b border-border/40 pb-2 last:border-0">
      <span className="text-text-muted">{label}</span>
      <span className={`font-mono tabular-nums font-semibold ${color[tone]}`}>{value}</span>
    </div>
  );
}
