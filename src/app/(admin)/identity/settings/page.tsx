"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityErrorState, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import { Settings as SettingsIcon, Lock, Database, Radio, ShieldQuestion } from "lucide-react";

interface Settings {
  accountMatching: Record<string, unknown>;
  registrationPolicy: Record<string, unknown>;
  provisioningDefaults: Record<string, unknown>;
  sessionPolicy: Record<string, unknown>;
  loginRestrictions: Record<string, unknown>;
  auditRetentionDays: number;
  notifications: Record<string, boolean>;
  pendingServerIntegration: string[];
}

interface AuthConfig {
  auth_mode: string;
  providerAvailability: string[];
  loginMethods: string[];
  mockOrLive: string;
}

interface AuthSession {
  authenticated: boolean;
  mockMode: boolean;
  userId: string;
  role: string;
}

export default function IdentitySettingsPage() {
  const res = useIdentityApi<Settings>("/api/v1/identity/settings");
  const auth = useIdentityApi<AuthConfig>("/api/v1/identity/auth/config");
  const session = useIdentityApi<AuthSession>("/api/v1/identity/auth/session");

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;
  const s = res.data;
  if (!s) return <div className="text-sm text-text-muted">Loading…</div>;

  return (
    <div>
      <IdentityPageHeader
        title="Settings"
        subtitle="Identity, matching, and security configuration"
        actions={<IdentityStatusBadge status={auth.data ? auth.data.mockOrLive : "pending"} />}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Account matching">
          <KV k="Strategy" v={String(s.accountMatching.strategy)} />
          <KV k="Auto-link new identities" v={String(s.accountMatching.autoLink)} locked />
        </Card>

        <Card title="Registration & provisioning">
          <KV k="Self-service registration" v={String(s.registrationPolicy.selfServe)} locked />
          <KV k="Approval required" v={String(s.registrationPolicy.approvalRequired)} />
          <KV k="Default status" v={String(s.provisioningDefaults.defaultStatus)} />
        </Card>

        <Card title="Session policy">
          <KV k="Session TTL" v={`${s.sessionPolicy.sessionTtlHours}h`} />
          <KV k="Max concurrent" v={String(s.sessionPolicy.maxConcurrent)} />
          <KV k="Idle timeout" v={`${s.sessionPolicy.idleTimeoutMin} min`} />
        </Card>

        <Card title="Security & audit">
          <KV k="Max failed attempts" v={String(s.loginRestrictions.maxFailedAttempts)} locked />
          <KV k="Audit retention" v={`${s.auditRetentionDays} days`} locked />
          <div className="flex items-center gap-2 text-xs text-amber-400 mt-3">
            <Lock className="w-3.5 h-3.5" />
            Read-only — pending server integration: {s.pendingServerIntegration.join(", ")}
          </div>
        </Card>

        <Card title="Runtime" icon={<Radio className="w-4 h-4" />}>
          <KV k="Auth mode" v={auth.data?.auth_mode ?? "…"} />
          <KV k="Configured login methods" v={auth.data?.loginMethods.join(", ") || "…"} />
          <KV k="Calling identity" v={session.data ? `${session.data.userId} (${session.data.role})` : "…"} />
          <KV k="Data store" v="in-memory seed (per process)" />
          <KV k="Event transport" v="in-process bus — no cross-browser push" />
          <p className="mt-2 flex items-start gap-1.5 text-[11px] text-text-muted leading-4">
            <ShieldQuestion className="w-3.5 h-3.5 mt-px shrink-0" />
            The session shown here is a fixed mock identity, not a login. Nothing on this screen
            configures a real identity provider.
          </p>
        </Card>

        <Card title="Notifications" icon={<Database className="w-4 h-4" />}>
          {Object.entries(s.notifications).map(([key, value]) => (
            <KV key={key} k={key.replace(/^on/, "On ").replace(/([A-Z])/g, " $1").toLowerCase()} v={String(value)} locked />
          ))}
        </Card>
      </div>
    </div>
  );
}

function Card({
  title,
  children,
  icon,
}: {
  title: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-bg-elevated p-5">
      <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
        {icon ?? <SettingsIcon className="w-4 h-4" />} {title}
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function KV({ k, v, locked }: { k: string; v: string; locked?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-text-muted flex items-center gap-1.5">
        {k}
        {locked && <span className="text-[10px] text-amber-400">read-only</span>}
      </span>
      <span className="font-mono text-xs text-right break-words">{v}</span>
    </div>
  );
}
