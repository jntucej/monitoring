"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { ShieldCheck, Fingerprint, Cloud, KeyRound } from "lucide-react";

/**
 * Authentication overview (addendum A). Surfaces the real auth settings
 * (from /identity/settings) + provider availability, clearly marking which
 * providers are simulated (mock) vs configured (live).
 */
interface Settings {
  accountMatching?: { strategy?: string; autoLink?: boolean };
  registrationPolicy?: { selfServe?: boolean; approvalRequired?: boolean };
  sessionPolicy?: { sessionTtlHours?: number; maxConcurrent?: number; idleTimeoutMin?: number };
  loginRestrictions?: { maxFailedAttempts?: number; lockoutMin?: number };
}

export default function IdentityAuthenticationPage() {
  const settings = useIdentityApi<Settings>("/api/v1/identity/settings");
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];

  if (settings.error) return <div className="text-sm text-rose-400">Could not load auth settings: {settings.error}</div>;

  const s = settings.data ?? {};
  return (
    <div>
      <IdentityPageHeader title="Authentication" subtitle="Auth methods, matching policy, session & login rules." />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Identity matching</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Strategy" value={s.accountMatching?.strategy ?? "—"} />
            <R label="Auto-link (unverified email)" value={s.accountMatching?.autoLink ? "enabled" : "disabled (safe)"} />
          </dl>
          <p className="mt-2 text-[11px] text-text-muted">Unverified email auto-linking is off by design — linking requires server-side verification.</p>
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Fingerprint className="w-4 h-4" /> Registration policy</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Self-serve registration" value={s.registrationPolicy?.selfServe ? "allowed" : "disabled"} />
            <R label="Approval required" value={s.registrationPolicy?.approvalRequired ? "yes" : "no"} />
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><KeyRound className="w-4 h-4" /> Session policy</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Session TTL" value={`${s.sessionPolicy?.sessionTtlHours ?? 8}h`} />
            <R label="Max concurrent" value={String(s.sessionPolicy?.maxConcurrent ?? 5)} />
            <R label="Idle timeout" value={`${s.sessionPolicy?.idleTimeoutMin ?? 30}m`} />
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Cloud className="w-4 h-4" /> Login restrictions</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Max failed attempts" value={String(s.loginRestrictions?.maxFailedAttempts ?? 5)} />
            <R label="Lockout" value={`${s.loginRestrictions?.lockoutMin ?? 15}m`} />
          </dl>
        </section>

        <section className="md:col-span-2 rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3">Providers available</h2>
          <div className="flex flex-wrap gap-2">
            {list.map((p) => (
              <span key={p.id} className="flex items-center gap-1.5 rounded-full border border-border bg-bg-surface px-3 py-1 text-xs">
                {p.kind} <IdentityStatusBadge status={p.status} />
              </span>
            ))}
            {list.length === 0 && <span className="text-xs text-text-muted">No providers registered.</span>}
          </div>
        </section>
      </div>
    </div>
  );
}

function R({ label, value }: { label: string; value: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-text-muted">{label}</dt><dd className="text-text-primary text-right">{value}</dd></div>;
}
