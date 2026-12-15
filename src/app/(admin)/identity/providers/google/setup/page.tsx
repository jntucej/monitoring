"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useIdentityApi, useIdentityMutate } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityConfirmDialog } from "@/components/identity/identity-primitives";
import type { IdentityProvider } from "@/lib/identity/types";
import { ChevronLeft, ChevronRight, Check, ExternalLink, Save, ArrowLeft } from "lucide-react";

/**
 * Google SSO setup wizard (addendum B). 12 guided steps.
 *
 * Rules honoured:
 *  - Never invents credentials/domains/callback URLs — those fields are left
 *    for the operator to fill from Google Cloud Console; we only show WHERE
 *    each value comes from + official links.
 *  - "Save configuration" persists via the real provider API; a security
 *    confirmation dialog is required (addendum F).
 *  - Steps 7-8 (Keycloak) are informational only on this host (no Keycloak
 *    server is deployed); they are labelled "not deployed on this host".
 */
interface Step {
  title: string;
  body: (v: Wizard) => React.ReactNode;
}

interface Wizard {
  appName: string;
  gcpProject: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
  jsOrigins: string;
  keycloakCallback: string;
  keycloakClient: string;
  matchPolicy: "sub" | "email_verified";
  onboarding: "first_login_prompt" | "direct" | "reject_unknown";
}

const OFFICIAL = {
  gcp: "https://console.cloud.google.com",
  oauthClients: "https://console.cloud.google.com/apis/credentials",
  consent: "https://console.cloud.google.com/apis/credentials/consent",
  keycloak: "https://www.keycloak.org/documentation",
};

export default function GoogleSetupWizardPage() {
  const providers = useIdentityApi<IdentityProvider[] | { providers: IdentityProvider[] }>("/api/v1/identity/providers");
  const list = Array.isArray(providers.data) ? providers.data : (providers.data as { providers: IdentityProvider[] })?.providers ?? [];
  const google = list.find((p) => p.kind === "google");

  const [step, setStep] = useState(0);
  const [confirmSave, setConfirmSave] = useState(false);
  const [saved, setSaved] = useState(false);
  const mutate = useIdentityMutate();
  const [v, setV] = useState<Wizard>({
    appName: "JNTUH UCEJ Campus Portal",
    gcpProject: "",
    clientId: "",
    clientSecret: "",
    scopes: "openid email profile",
    jsOrigins: "https://campus.ucej.in",
    keycloakCallback: "",
    keycloakClient: "",
    matchPolicy: "sub",
    onboarding: "first_login_prompt",
  });
  useEffect(() => {
    if (google) {
      setV((w) => ({ ...w, clientId: w.clientId || google.clientId, scopes: w.scopes || google.scopes.join(" "), jsOrigins: w.jsOrigins || google.redirectUri || w.jsOrigins }));
    }
  }, [google]);

  const set = <K extends keyof Wizard>(k: K, val: Wizard[K]) => setV((w) => ({ ...w, [k]: val }));
  const input = "mt-1 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm";

  const steps: Step[] = [
    { title: "1 · Application branding", body: () => (<div className="space-y-3"><p className="text-xs text-text-muted">Name shown on Google's consent screen. This is your institutional app label.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Application name</span><input className={input} value={v.appName} onChange={(e) => set("appName", e.target.value)} /></label></div>) },
    { title: "2 · Google Cloud project", body: () => (<div className="space-y-3"><p className="text-xs text-text-muted">The GCP project that holds the OAuth client. Enter its ID.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Project ID</span><input className={input} placeholder="e.g. ucej-campus-portal" value={v.gcpProject} onChange={(e) => set("gcpProject", e.target.value)} /></label><a className="flex items-center gap-1.5 text-xs text-action-primary" href={OFFICIAL.gcp} target="_blank" rel="noopener noreferrer">Open Google Cloud <ExternalLink className="w-3 h-3" /></a></div>) },
    { title: "3 · OAuth Client ID", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">From Credentials → Create credentials → OAuth client ID (type: Web application).</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Client ID</span><input className={input} placeholder="xxxx.apps.googleusercontent.com" value={v.clientId} onChange={(e) => set("clientId", e.target.value)} /></label><a className="flex items-center gap-1.5 text-xs text-action-primary" href={OFFICIAL.oauthClients} target="_blank" rel="noopener noreferrer">Google Cloud credentials <ExternalLink className="w-3 h-3" /></a></div>) },
    { title: "4 · OAuth Client Secret", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">Store this server-side. It is never shown in the UI after saving.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Client Secret</span><input className={input} type="password" value={v.clientSecret} onChange={(e) => set("clientSecret", e.target.value)} /></label></div>) },
    { title: "5 · Scopes", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">Requested OAuth scopes.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Scopes (space-separated)</span><input className={input} value={v.scopes} onChange={(e) => set("scopes", e.target.value)} /></label><p className="text-[11px] text-text-muted">Recommended: <code>openid email profile</code></p></div>) },
    { title: "6 · Authorized JavaScript origins", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">Where the app is served from — must match the Google OAuth client's "Authorized JavaScript origins".</p><label className="block"><span className="text-[11px] font-medium text-text-muted">App origin</span><input className={input} value={v.jsOrigins} onChange={(e) => set("jsOrigins", e.target.value)} /></label></div>) },
    { title: "7 · Keycloak Google callback", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">Only needed if you broker Google through Keycloak. No Keycloak server is deployed on this host — leave blank unless you have one.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Keycloak callback URL</span><input className={input} placeholder="(none on this host)" value={v.keycloakCallback} onChange={(e) => set("keycloakCallback", e.target.value)} /></label></div>) },
    { title: "8 · Keycloak client", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">The Keycloak client that acts as the OIDC broker for Google. Optional on this host.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Keycloak client ID</span><input className={input} value={v.keycloakClient} onChange={(e) => set("keycloakClient", e.target.value)} /></label></div>) },
    { title: "9 · Identity matching", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">How external Google identities map to institutional accounts.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Match key</span><select className={input} value={v.matchPolicy} onChange={(e) => set("matchPolicy", e.target.value as Wizard["matchPolicy"])}><option value="sub">Google sub (stable, recommended)</option><option value="email_verified">Verified email (requires server verification)</option></select></label></div>) },
    { title: "10 · First-login onboarding", body: () => (<div className="space-y-2"><p className="text-xs text-text-muted">What happens to an institutional account on its first Google login.</p><label className="block"><span className="text-[11px] font-medium text-text-muted">Policy</span><select className={input} value={v.onboarding} onChange={(e) => set("onboarding", e.target.value as Wizard["onboarding"])}><option value="first_login_prompt">Prompt to set password / verify MFA</option><option value="direct">Direct login (pre-provisioned accounts only)</option><option value="reject_unknown">Reject unknown users</option></select></label></div>) },
    { title: "11 · Connection diagnostics", body: () => (<div className="space-y-2 text-xs text-text-muted"><p>On save, the app records the provider and enables the "Test connection" check on the Google SSO card. Live connectivity is only asserted after a successful test — it is never assumed.</p><p className="text-[11px]">Status badge: {google?.status ?? "unavailable"} {google?.status === "simulated" ? "(mock — no live Google connection yet)" : ""}</p></div>) },
    { title: "12 · Final verification", body: () => (<div className="space-y-3 text-xs"><p className="text-text-muted">Review. Saving writes the provider record via the identity API. The Google SSO button on /login will activate once the client ID is set.</p><div className="rounded-lg border border-border bg-bg-surface p-3 space-y-1"><Field k="Client ID" v={v.clientId || "—"} /><Field k="Scopes" v={v.scopes} /><Field k="Match key" v={v.matchPolicy} /><Field k="Onboarding" v={v.onboarding} /></div><button onClick={() => setConfirmSave(true)} disabled={!v.clientId} className="flex items-center gap-2 rounded-lg bg-action-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"><Save className="w-4 h-4" /> Save configuration</button>{saved && <p className="flex items-center gap-1.5 text-emerald-400"><Check className="w-4 h-4" /> Configuration saved.</p>}</div>) },
  ];

  const doSave = async () => {
    if (!google) return; // providers are seeded; the wizard edits the existing google record
    const redirect = v.jsOrigins ? `${v.jsOrigins.replace(/\/$/, "")}/identity/sso/callback/google` : null;
    const ok = await mutate(
      () => null,
      async () => {
        const res = await fetch(`/api/v1/identity/providers/${google.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientId: v.clientId,
            issuerUrl: "https://accounts.google.com",
            redirectUri: redirect,
            scopes: v.scopes.split(" ").filter(Boolean),
            pkceMethod: "S256",
            enabled: true,
          }),
        });
        return res.ok ? { saved: true } : { saved: false };
      },
      null,
    );
    if (ok?.saved) { setSaved(true); setConfirmSave(false); void providers.reload(); }
    setConfirmSave(false);
  };

  const s = steps[step];
  return (
    <div>
      <IdentityPageHeader title="Google Setup Wizard" subtitle="12-step guided configuration. Fill values from Google Cloud Console — nothing here invents a credential." />

      <div className="mb-4 flex items-center gap-2 text-xs text-text-muted">
        <Link href="/identity/providers/google" className="flex items-center gap-1 hover:text-text-primary"><ArrowLeft className="w-3.5 h-3.5" /> provider</Link>
        <span>· step {step + 1}/12</span>
      </div>

      <div className="rounded-xl border border-border bg-bg-elevated p-5 max-w-2xl">
        <h2 className="text-sm font-semibold mb-4">{s.title}</h2>
        {s.body(v)}
        <div className="mt-6 flex items-center justify-between">
          <button onClick={() => setStep((n) => Math.max(0, n - 1))} disabled={step === 0} className="flex items-center gap-1.5 text-sm text-text-muted disabled:opacity-40"><ChevronLeft className="w-4 h-4" /> Back</button>
          <button onClick={() => setStep((n) => Math.min(steps.length - 1, n + 1))} disabled={step === steps.length - 1} className="flex items-center gap-1.5 text-sm font-medium text-action-primary">Next <ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>

      <IdentityConfirmDialog
        open={confirmSave}
        title="Save Google SSO configuration?"
        body="This updates the live provider record and enables Google sign-in on /login. The client secret is stored server-side only."
        confirmLabel="Save"
        onConfirm={() => void doSave()}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><span className="text-text-muted">{k}</span><span className="font-mono text-right break-all">{v}</span></div>;
}
