"use client";

import { useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { Network, RefreshCw, CheckCircle2, XCircle } from "lucide-react";

/**
 * OIDC Discovery viewer (addendum A). Shows each provider's issuer + the
 * .well-known/openid-configuration endpoints when a real issuer is set, or
 * the well-known Google endpoints for the google provider. Clearly separates
 * "configured" (real) from "simulated" (mock, no live fetch).
 */
export default function IdentityOidcPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];

  const [fetched, setFetched] = useState<Record<string, { ok: boolean; endpoints?: Record<string, string>; error?: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const fetchDoc = async (p: IdentityProvider) => {
    setBusy(p.id);
    const issuer = p.kind === "google" ? "https://accounts.google.com" : p.issuerUrl;
    if (!issuer) { setFetched((f) => ({ ...f, [p.id]: { ok: false, error: "No issuer URL configured for this provider." } })); setBusy(null); return; }
    try {
      const res = await fetch(`${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const doc = (await res.json()) as Record<string, string>;
      setFetched((f) => ({ ...f, [p.id]: { ok: true, endpoints: { issuer: doc.issuer, authorization_endpoint: doc.authorization_endpoint, token_endpoint: doc.token_endpoint, userinfo_endpoint: doc.userinfo_endpoint, jwks_uri: doc.jwks_uri, end_session_endpoint: doc.end_session_endpoint } } }));
    } catch (e) {
      setFetched((f) => ({ ...f, [p.id]: { ok: false, error: (e as Error).message } }));
    }
    setBusy(null);
  };

  if (providers.error) return <div className="text-sm text-rose-400">{providers.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="OIDC Discovery" subtitle="Inspect each provider's OpenID Connect discovery document. Live fetch only when a real issuer is set." />
      <div className="space-y-4">
        {list.map((p) => {
          const r = fetched[p.id];
          return (
            <section key={p.id} className="rounded-xl border border-border bg-bg-elevated p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Network className="w-4 h-4 text-text-muted" />
                  <span className="text-sm font-semibold">{p.name ?? p.kind}</span>
                  <IdentityStatusBadge status={p.status} />
                </div>
                <button onClick={() => void fetchDoc(p)} disabled={busy === p.id} className="flex items-center gap-1.5 text-xs text-action-primary disabled:opacity-40">
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === p.id ? "animate-spin" : ""}`} /> {busy === p.id ? "Fetching…" : "Fetch"}
                </button>
              </div>
              {p.status === "simulated" && !r?.ok && (
                <p className="text-xs text-text-muted mb-2">Provider is simulated (mock). Discovery is not fetched against a live server until it is configured.</p>
              )}
              {r?.ok && r.endpoints && (
                <dl className="space-y-1.5 text-[11px]">
                  {Object.entries(r.endpoints).filter(([, v]) => v).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3"><dt className="text-text-muted flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-emerald-500" />{k}</dt><dd className="font-mono text-right break-all max-w-[65%]">{v}</dd></div>
                  ))}
                </dl>
              )}
              {r?.error && <p className="mt-2 flex items-center gap-1.5 text-xs text-rose-400"><XCircle className="w-3.5 h-3.5" /> {r.error}</p>}
            </section>
          );
        })}
        {list.length === 0 && <p className="text-sm text-text-muted">No providers registered.</p>}
      </div>
    </div>
  );
}
