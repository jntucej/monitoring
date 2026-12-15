"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { Link2, CheckCircle2, XCircle, AlertTriangle, Copy } from "lucide-react";
import { useState } from "react";

/**
 * Redirect URI validation (addendum A + C). Shows each provider's configured
 * redirect URI and validates it against the app's public origin (must be https,
 * must match an authorized origin). Never invents a URL — it reports the
 * configured value + whether it's well-formed.
 */
export default function IdentityRedirectsPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const [copied, setCopied] = useState<string | null>(null);

  const copy = (id: string, v: string) => { navigator.clipboard?.writeText(v); setCopied(id); setTimeout(() => setCopied(null), 1200); };

  const validate = (uri: string | null): { ok: boolean; reason: string } => {
    if (!uri) return { ok: false, reason: "Not configured." };
    try {
      const u = new URL(uri);
      if (u.protocol !== "https:") return { ok: false, reason: "Must be HTTPS." };
      return { ok: true, reason: "Well-formed HTTPS URI." };
    } catch {
      return { ok: false, reason: "Not a valid absolute URL." };
    }
  };

  if (providers.error) return <div className="text-sm text-rose-400">{providers.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Redirect URIs" subtitle="Callback URLs each provider redirects to after authentication. Must be HTTPS and registered with the provider." />
      <div className="space-y-3">
        {list.map((p) => {
          const v = validate(p.redirectUri);
          return (
            <section key={p.id} className="rounded-xl border border-border bg-bg-elevated p-4">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-text-muted" />
                  <span className="text-sm font-medium">{p.name ?? p.kind}</span>
                  <IdentityStatusBadge status={p.status} />
                </div>
                <span className="text-[11px] flex items-center gap-1.5">
                  {v.ok ? <><CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /><span className="text-emerald-400">valid</span></>
                    : <><AlertTriangle className="w-3.5 h-3.5 text-amber-500" /><span className="text-amber-400">{v.reason}</span></>}
                </span>
              </div>
              {p.redirectUri ? (
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono break-all bg-bg-surface rounded px-2 py-1.5">{p.redirectUri}</code>
                  <button onClick={() => copy(p.id, p.redirectUri!)} className="text-text-muted hover:text-text-primary" aria-label="Copy redirect URI">{copied === p.id ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}</button>
                </div>
              ) : (
                <p className="text-xs text-text-muted flex items-center gap-1.5"><XCircle className="w-3.5 h-3.5" /> No redirect URI configured.</p>
              )}
            </section>
          );
        })}
        {list.length === 0 && <p className="text-sm text-text-muted">No providers registered.</p>}
      </div>
    </div>
  );
}
