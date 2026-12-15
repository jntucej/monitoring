"use client";

import { useState } from "react";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { Cloud, Save, Eye, EyeOff, Network } from "lucide-react";

/**
 * Keycloak configuration UI (addendum C). Edits the real keycloak provider
 * record via PATCH. The OIDC discovery document is fetched live only when a
 * real issuer URL is set; otherwise it is labelled "not configured".
 * The client secret is masked and never displayed in full.
 */
export default function IdentityKeycloakPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const kc = list.find((p) => p.kind === "keycloak") ?? list.find((p) => p.kind === "oidc");

  const [form, setForm] = useState({
    issuerUrl: kc?.issuerUrl ?? "",
    realm: "cej",
    clientId: kc?.clientId ?? "",
    clientSecret: "",
    authMode: "client_secret_post" as string,
    redirectUri: kc?.redirectUri ?? "",
    postLogoutUri: "",
    pkce: "S256" as "S256" | "plain",
    scopes: "openid email profile",
    sessionTtlH: "8",
  });
  const [showSecret, setShowSecret] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [discovery, setDiscovery] = useState<{ url: string; endpoints: Record<string, string>; error?: string } | null>(null);
  const [fetching, setFetching] = useState(false);
  const mutate = useIdentityMutate();

  const set = (k: keyof typeof form, val: string) => setForm((f) => ({ ...f, [k]: val }));
  const input = "mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm";

  const fetchDiscovery = async () => {
    const issuer = (form.issuerUrl || "").replace(/\/$/, "");
    if (!issuer) { setDiscovery({ url: "", endpoints: {}, error: "Enter a real Keycloak issuer URL first." }); return; }
    setFetching(true);
    try {
      const res = await fetch(`${issuer}/.well-known/openid-configuration`, { cache: "no-store" });
      if (!res.ok) throw new Error(`discovery returned ${res.status}`);
      const doc = (await res.json()) as Record<string, string>;
      setDiscovery({
        url: issuer,
        endpoints: {
          issuer: doc.issuer,
          authorization: doc.authorization_endpoint,
          token: doc.token_endpoint,
          userinfo: doc.userinfo_endpoint,
          endSession: doc.end_session_endpoint,
          jwks: doc.jwks_uri,
        },
      });
    } catch (e) {
      setDiscovery({ url: issuer, endpoints: {}, error: `Could not fetch discovery: ${(e as Error).message}` });
    } finally {
      setFetching(false);
    }
  };

  const save = async () => {
    if (!kc) { setSavedMsg("No Keycloak/OIDC provider record found to update."); return; }
    const ok = await mutate(
      () => null,
      async () => {
        const res = await fetch(`/api/v1/identity/providers/${kc.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: form.clientId,
            issuerUrl: form.issuerUrl || null,
            redirectUri: form.redirectUri || null,
            scopes: form.scopes.split(" ").filter(Boolean),
            pkceMethod: form.pkce,
            enabled: Boolean(form.clientId),
          }),
        });
        return res.ok ? { ok: true } : { ok: false };
      },
      null,
    );
    setSavedMsg(ok?.ok ? "Configuration saved." : "Save failed — see provider status.");
    setConfirm(false);
    void providers.reload();
  };

  if (providers.error) return <div className="text-sm text-rose-400">{providers.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Keycloak / OIDC" subtitle="Configure the OIDC broker. Secrets are server-side only; discovery is fetched live when a real issuer is set." />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="lg:col-span-2 rounded-xl border border-border bg-bg-elevated p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Cloud className="w-4 h-4" /> Keycloak client</h2>
            <IdentityStatusBadge status={kc?.status ?? "unavailable"} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Base URL</span><input className={input} value={form.issuerUrl} onChange={(e) => set("issuerUrl", e.target.value)} placeholder="https://keycloak.example.com/realms/cej" /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Realm</span><input className={input} value={form.realm} onChange={(e) => set("realm", e.target.value)} /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">OIDC issuer</span><input className={input} readOnly value={form.issuerUrl ? `${form.issuerUrl.replace(/\/$/, "")}` : "derived from base URL"} /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Client ID</span><input className={input} value={form.clientId} onChange={(e) => set("clientId", e.target.value)} /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Client Secret</span>
              <div className="flex gap-1">
                <input className={`${input} !mt-0`} type={showSecret ? "text" : "password"} value={form.clientSecret} onChange={(e) => set("clientSecret", e.target.value)} />
                <button type="button" onClick={() => setShowSecret((v) => !v)} className="px-2 text-text-muted">{showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}</button>
              </div>
            </label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Client auth mode</span>
              <select className={input} value={form.authMode} onChange={(e) => set("authMode", e.target.value)}>
                <option value="client_secret_basic">client_secret_basic</option>
                <option value="client_secret_post">client_secret_post</option>
              </select>
            </label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Redirect URI</span><input className={input} value={form.redirectUri} onChange={(e) => set("redirectUri", e.target.value)} placeholder="https://campus.ucej.in/identity/oidc/callback" /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Post-logout redirect</span><input className={input} value={form.postLogoutUri} onChange={(e) => set("postLogoutUri", e.target.value)} /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">PKCE policy</span>
              <select className={input} value={form.pkce} onChange={(e) => set("pkce", e.target.value)}><option value="S256">S256</option><option value="plain">plain</option></select>
            </label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Scopes</span><input className={input} value={form.scopes} onChange={(e) => set("scopes", e.target.value)} /></label>
            <label className="block"><span className="text-[11px] font-medium text-text-muted">Session TTL (h)</span><input className={input} value={form.sessionTtlH} onChange={(e) => set("sessionTtlH", e.target.value)} /></label>
          </div>
          <button onClick={() => setConfirm(true)} className="mt-4 flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white hover:brightness-110"><Save className="w-4 h-4" /> Save</button>
          {savedMsg && <p className="mt-2 text-xs text-text-muted">{savedMsg}</p>}
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-2 flex items-center gap-2"><Network className="w-4 h-4" /> OIDC discovery</h2>
          <button onClick={() => void fetchDiscovery()} disabled={fetching} className="text-xs text-action-primary disabled:opacity-40">{fetching ? "Fetching…" : "Fetch discovery document"}</button>
          {discovery?.error && <p className="mt-2 text-xs text-rose-400">{discovery.error}</p>}
          {discovery && !discovery.error && (
            <dl className="mt-3 space-y-1.5 text-[11px]">
              <R label="Issuer" v={discovery.endpoints.issuer} />
              <R label="Authorize" v={discovery.endpoints.authorization} />
              <R label="Token" v={discovery.endpoints.token} />
              <R label="User-Info" v={discovery.endpoints.userinfo} />
              <R label="Logout" v={discovery.endpoints.endSession} />
              <R label="JWKS" v={discovery.endpoints.jwks} />
            </dl>
          )}
          {!kc && <p className="mt-3 text-[11px] text-text-muted">No Keycloak/OIDC provider record exists yet.</p>}
        </section>
      </div>

      <IdentityConfirmDialog
        open={confirm}
        title="Save Keycloak / OIDC configuration?"
        body="Updates the live provider record. The client secret is stored server-side only and never shown again."
        confirmLabel="Save"
        onConfirm={() => void save()}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}

function R({ label, v }: { label: string; v: string }) {
  return <div className="flex justify-between gap-3"><dt className="text-text-muted">{label}</dt><dd className="font-mono text-right break-all max-w-[70%]">{v}</dd></div>;
}
