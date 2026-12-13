"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { KeyRound, ShieldCheck, Wifi } from "lucide-react";

export default function IdentitySsoPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const google = list.find((p) => p.kind === "google");
  const keycloak = list.find((p) => p.kind === "keycloak");

  return (
    <div>
      <IdentityPageHeader title="SSO Configuration" subtitle="Authentication methods, provider connection, and matching rules" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Auth methods */}
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4" /> Authentication methods</h2>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between"><span>Mock login</span><IdentityStatusBadge status="active" /></div>
            <div className="flex items-center justify-between"><span>Google OIDC</span><IdentityStatusBadge status={google?.status ?? "unavailable"} /></div>
            <div className="flex items-center justify-between"><span>Keycloak broker</span><IdentityStatusBadge status={keycloak?.status ?? "unavailable"} /></div>
          </div>
        </section>

        {/* Provider config */}
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><KeyRound className="w-4 h-4" /> Google provider</h2>
          {google ? (
            <dl className="space-y-1.5 text-xs">
              <CfgRow label="Client ID" value={google.clientId} />
              <CfgRow label="Issuer" value={google.issuerUrl ?? "—"} />
              <CfgRow label="Redirect" value={google.redirectUri ?? "—"} />
              <CfgRow label="Scopes" value={google.scopes.join(" ")} />
              <CfgRow label="PKCE" value={google.pkceMethod} />
              <CfgRow label="Secret" value={<span className="text-text-muted italic">server-side only</span>} />
            </dl>
          ) : (
            <p className="text-xs text-text-muted">Google provider not configured.</p>
          )}
        </section>

        {/* OIDC config */}
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Wifi className="w-4 h-4" /> Keycloak broker</h2>
          {keycloak ? (
            <dl className="space-y-1.5 text-xs">
              <CfgRow label="Issuer" value={keycloak.issuerUrl ?? "—"} />
              <CfgRow label="Client" value={keycloak.clientId} />
              <CfgRow label="Redirect" value={keycloak.redirectUri ?? "—"} />
              <CfgRow label="PKCE" value={keycloak.pkceMethod} />
              <CfgRow label="Status" value={keycloak.status} />
            </dl>
          ) : (
            <p className="text-xs text-text-muted">Keycloak not configured.</p>
          )}
        </section>

        {/* Identity matching rules */}
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3">Identity matching rules</h2>
          <ol className="space-y-2 text-xs text-text-secondary list-decimal list-inside">
            <li>Use Google <code>sub</code> as the stable external identifier.</li>
            <li>Never rely on email alone as a permanent identity.</li>
            <li>Match verified email to an institutional account.</li>
            <li>Confirm institutional account status is active.</li>
            <li>Link only after verification — no auto-link of new identities.</li>
          </ol>
        </section>
      </div>
    </div>
  );
}

function CfgRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text-primary text-right max-w-[60%] break-words">{value}</dd>
    </div>
  );
}
