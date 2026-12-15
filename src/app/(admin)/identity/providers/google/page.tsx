"use client";

import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { Fingerprint, ArrowRight, ExternalLink, Eye, EyeOff, Wifi } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

/**
 * Google SSO provider card (addendum A + B). Reads the real provider record.
 * The client secret is NEVER rendered (server-side only). "Setup Wizard"
 * links to the guided 12-step configuration at /identity/providers/google/setup.
 */
export default function GoogleProviderPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const google = list.find((p) => p.kind === "google");

  const [showId, setShowId] = useState(false);
  const mask = (v: string, reveal: boolean) => (reveal ? v : v.length > 10 ? `${v.slice(0, 4)}••••${v.slice(-4)}` : v);

  const testConnection = useIdentityMutate();

  if (providers.error) {
    return <div className="text-sm text-rose-400">Could not load providers: {providers.error}</div>;
  }
  if (providers.loading) return <div className="text-sm text-text-muted">Loading Google provider…</div>;

  return (
    <div>
      <IdentityPageHeader
        title="Google SSO"
        subtitle="OAuth 2.0 / OIDC provider for institutional sign-in. Configure via the setup wizard."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 rounded-xl border border-border bg-bg-elevated p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-lg bg-bg-surface border border-border"><Fingerprint className="w-4 h-4 text-action-primary" /></div>
              <div>
                <div className="text-sm font-semibold">Google OpenID Connect</div>
                <div className="text-[11px] text-text-muted uppercase">kind: google</div>
              </div>
            </div>
            <IdentityStatusBadge status={google?.status ?? "unavailable"} />
          </div>

          {google ? (
            <dl className="space-y-2 text-xs">
              <Row label="Client ID" value={
                <span className="flex items-center gap-2">
                  <code className="break-all font-mono">{mask(google.clientId, showId)}</code>
                  <button onClick={() => setShowId((v) => !v)} aria-label="Toggle client id visibility" className="text-text-muted hover:text-text-primary">
                    {showId ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </span>
              } />
              <Row label="Issuer" value={google.issuerUrl ?? "https://accounts.google.com"} />
              <Row label="Redirect URI" value={google.redirectUri ?? "/identity/sso/callback/google"} />
              <Row label="Scopes" value={google.scopes.join(" ")} />
              <Row label="PKCE" value={google.pkceMethod} />
              <Row label="Enabled" value={google.enabled ? "yes" : "no"} />
              <Row label="Client Secret" value={<span className="italic text-text-muted">server-side only — never exposed</span>} />
            </dl>
          ) : (
            <div className="text-sm text-text-muted py-4">
              No Google provider record yet. Use the setup wizard to create it.
            </div>
          )}
        </section>

        <section className="space-y-3">
          <Link
            href="/identity/providers/google/setup"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-action-primary px-4 py-3 text-sm font-semibold text-white shadow-sm hover:brightness-110"
          >
            Open Setup Wizard <ArrowRight className="w-4 h-4" />
          </Link>

          <button
            onClick={async () => {
              try {
                const data = await testConnection(
                  () => null,
                  async () => {
                    const res = await fetch(`/api/v1/identity/providers/${google!.id}/test-connection`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
                    return (await res.json().catch(() => null)) as { connected?: boolean; latencyMs?: number };
                  },
                  null,
                );
                void data;
              } catch { /* surfaced by status */ }
            }}
            disabled={!google}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg-surface px-4 py-3 text-sm font-medium hover:brightness-110 disabled:opacity-40"
          >
            <Wifi className="w-4 h-4" /> Test connection
          </button>

          <a
            href="https://console.cloud.google.com/apis/credentials"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2 rounded-xl border border-border bg-bg-surface px-4 py-2.5 text-xs text-text-muted hover:text-text-primary"
          >
            Google Cloud Console <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </section>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-text-muted">{label}</dt>
      <dd className="text-text-primary text-right max-w-[65%] break-words">{value}</dd>
    </div>
  );
}
