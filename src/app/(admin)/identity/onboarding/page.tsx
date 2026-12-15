"use client";

import { useIdentityApi } from "@/hooks/useIdentityApi";
import { IdentityPageHeader, IdentityStatusBadge } from "@/components/identity/identity-primitives";
import { UserPlus, Settings2, Lock, CheckCircle2 } from "lucide-react";

/**
 * Onboarding (addendum A + D). Shows the real first-login / registration
 * policy from /identity/settings and the matching rule, plus how pre-provisioned
 * institutional accounts flow in.
 */
interface Settings {
  accountMatching?: { strategy?: string; autoLink?: boolean };
  registrationPolicy?: { selfServe?: boolean; approvalRequired?: boolean };
  provisioningDefaults?: { defaultStatus?: string; defaultAcademicYear?: string };
}

export default function IdentityOnboardingPage() {
  const settings = useIdentityApi<Settings>("/api/v1/identity/settings");
  const s = settings.data ?? {};

  if (settings.error) return <div className="text-sm text-rose-400">{settings.error}</div>;

  return (
    <div>
      <IdentityPageHeader title="Onboarding" subtitle="How institutional accounts are provisioned and what happens on first login." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><UserPlus className="w-4 h-4" /> Provisioning</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Default account status" value={<span className="flex items-center gap-1"><IdentityStatusBadge status={s.provisioningDefaults?.defaultStatus ?? "provisioned"} /></span>} />
            <R label="Default academic year" value={s.provisioningDefaults?.defaultAcademicYear ?? "—"} />
          </dl>
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Lock className="w-4 h-4" /> First-login policy</h2>
          <dl className="space-y-1.5 text-xs">
            <R label="Matching strategy" value={s.accountMatching?.strategy ?? "verified_email_then_institutional_id"} />
            <R label="Auto-link unverified email" value={s.accountMatching?.autoLink ? "enabled" : "disabled"} />
            <R label="Self-serve registration" value={s.registrationPolicy?.selfServe ? "allowed" : "disabled"} />
            <R label="Approval required" value={s.registrationPolicy?.approvalRequired ? "yes" : "no"} />
          </dl>
        </section>

        <section className="md:col-span-2 rounded-xl border border-border bg-bg-elevated p-5">
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2"><Settings2 className="w-4 h-4" /> Identity lifecycle</h2>
          <ol className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-text-secondary">
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /><span><b>Pre-provisioned</b> — institutional account created from the directory/import before first login.</span></li>
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /><span><b>First-time Google link</b> — verified external subject (Google sub) links to the institutional account.</span></li>
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /><span><b>First-login onboarding</b> — MFA / password prompt per policy.</span></li>
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" /><span><b>Returning user</b> — direct login, no re-onboarding.</span></li>
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-rose-400 shrink-0" /><span><b>Unknown user rejection</b> — no verified match → no auto account creation.</span></li>
            <li className="rounded-lg border border-border bg-bg-surface p-3 flex gap-2"><CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0" /><span><b>Conflict</b> — two external identities for one account → flagged for resolution.</span></li>
          </ol>
        </section>
      </div>
    </div>
  );
}

function R({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex justify-between gap-3"><dt className="text-text-muted">{label}</dt><dd className="text-text-primary text-right">{value}</dd></div>;
}
