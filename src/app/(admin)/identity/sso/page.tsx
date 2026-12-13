"use client";

import { useState } from "react";
import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { KeyRound, ShieldCheck, Wifi, Search, AlertTriangle, CheckCircle2 } from "lucide-react";

export default function IdentitySsoPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const google = list.find((p) => p.kind === "google");
  const keycloak = list.find((p) => p.kind === "keycloak");

  // Live check against the matching contract, in dry-run mode so nothing links.
  const [email, setEmail] = useState("stu.001@jntucej.ac.in");
  const [subject, setSubject] = useState("google-sub-stu-2024-0001");
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<
    | { kind: "match"; userId: string; alreadyLinked: boolean }
    | { kind: "error"; text: string }
    | null
  >(null);

  const checkMatch = async () => {
    setChecking(true);
    setResult(null);
    try {
      const res = await fetch("/api/v1/identity/auth/identity/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verifiedEmail: email, externalSubject: subject, provider: "google", dryRun: true }),
      });
      const body = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: { userId: string; alreadyLinked: boolean }; error?: { message: string } }
        | null;
      if (res.ok && body?.success && body.data) {
        setResult({ kind: "match", userId: body.data.userId, alreadyLinked: body.data.alreadyLinked });
      } else {
        setResult({ kind: "error", text: body?.error?.message ?? `check failed (${res.status})` });
      }
    } catch {
      setResult({ kind: "error", text: "Network error" });
    } finally {
      setChecking(false);
    }
  };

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

      {/* Matching check — dry run of the contract, no link is created */}
      <section className="mt-4 rounded-xl border border-border bg-bg-elevated p-5">
        <h2 className="text-sm font-semibold mb-1 flex items-center gap-2">
          <Search className="w-4 h-4" /> Matching check
        </h2>
        <p className="text-xs text-text-muted mb-3">
          Runs the same matching contract a callback would use, in dry-run mode. It reports which
          account a verified identity resolves to without creating a link.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2">
          <label className="block">
            <span className="text-[11px] font-medium text-text-muted">Verified email</span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-text-muted">External subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm"
            />
          </label>
          <button
            onClick={() => void checkMatch()}
            disabled={checking || !email || !subject}
            className="self-end rounded-lg bg-action-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
          >
            {checking ? "Checking…" : "Check match"}
          </button>
        </div>

        {result?.kind === "match" && (
          <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Matches{" "}
            <a href={`/identity/users/${result.userId}`} className="underline">
              {result.userId}
            </a>
            {result.alreadyLinked ? " — already linked to this provider." : " — not linked yet."}
          </p>
        )}
        {result?.kind === "error" && (
          <p className="mt-3 flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-400">
            <AlertTriangle className="w-3.5 h-3.5" /> {result.text}
          </p>
        )}
      </section>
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
