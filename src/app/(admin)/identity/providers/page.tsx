"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import {
  IdentityPageHeader,
  IdentityStatusBadge,
  IdentityEmptyState,
  IdentityErrorState,
} from "@/components/identity/identity-primitives";
import { bindIdentityEvents } from "@/stores/identityStore";
import { useEffect, useState } from "react";
import type { IdentityProvider } from "@/lib/identity/types";
import { KeyRound, Plug, Power, Lock, ArrowRight } from "lucide-react";

export default function IdentityProvidersPage() {
  useEffect(() => bindIdentityEvents(), []);
  const res = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const providers = Array.isArray(res.data) ? res.data : (res.data as { providers: IdentityProvider[] })?.providers ?? [];
  const [validating, setValidating] = useState<string | null>(null);

  if (res.error) return <IdentityErrorState message={res.error} onRetry={res.reload} />;

  return (
    <div>
      <IdentityPageHeader
        title="Identity Providers"
        subtitle="SSO / OAuth identity sources. Secrets are server-side only."
      />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {providers.map((p) => (
          <section key={p.id} className="rounded-xl border border-border bg-bg-elevated p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-bg-surface border border-border">
                  <KeyRound className="w-4 h-4 text-action-primary" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-[11px] text-text-muted uppercase">{p.kind}</div>
                </div>
              </div>
              <IdentityStatusBadge status={p.status} />
            </div>

            <dl className="space-y-1.5 text-xs mb-4">
              <Row label="Client ID" value={<code className="break-all">{p.clientId}</code>} />
              <Row label="Issuer" value={p.issuerUrl ?? "—"} />
              <Row label="Redirect URI" value={p.redirectUri ?? "—"} />
              <Row label="Scopes" value={p.scopes.join(" ")} />
              <Row label="PKCE" value={p.pkceMethod} />
              <Row label="Last sync" value={p.lastSyncAt ? new Date(p.lastSyncAt).toLocaleString() : "Never"} />
            </dl>

            <div className="flex items-center gap-2">
              <button
                onClick={async () => {
                  setValidating(p.id);
                  await fetch(`/api/v1/identity/providers/${p.id}/validate`, { method: "POST" });
                  res.reload();
                  setValidating(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-bg-surface"
              >
                <Plug className="w-3.5 h-3.5" /> {validating === p.id ? "Validating…" : "Validate"}
              </button>
              <button
                onClick={async () => {
                  await fetch(`/api/v1/identity/providers/${p.id}/${p.enabled ? "disable" : "enable"}`, { method: "POST" });
                  res.reload();
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs ${p.enabled ? "border-rose-500/30 text-rose-400" : "border-emerald-500/30 text-emerald-400"}`}
              >
                <Power className="w-3.5 h-3.5" /> {p.enabled ? "Disable" : "Enable"}
              </button>
            </div>
          </section>
        ))}

        <section className="rounded-xl border border-dashed border-border p-5 text-xs text-text-muted">
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <Lock className="w-4 h-4" />
            <span className="text-sm font-semibold">Adding another provider</span>
          </div>
          <p className="leading-5">
            Provider registration is disabled in mock mode. When the OIDC flow lands, a provider is added
            by writing its client id and the <em>name</em> of the environment variable holding the client
            secret — the secret itself never reaches the database or this screen.
          </p>
          <a
            href="/identity/sso"
            className="mt-3 inline-flex items-center gap-1 text-action-primary hover:underline"
          >
            Open SSO configuration <ArrowRight className="w-3 h-3" />
          </a>
        </section>
      </div>
      {!providers.length && <IdentityEmptyState title="No providers configured" />}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text-primary text-right max-w-[60%] break-words">{value}</dd>
    </div>
  );
}
