"use client";
import { useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { KpiCard } from "@/components/shared/KpiCard";
import { fetchPolicies, STATE_LABEL, POLICY_DOMAINS, type PolicyRow } from "@/app/(approver)/principal/policies/page";

export default function PrincipalPolicyDetailPage() {
  const params = useParams<{ id: string }>();
  const sp = useSearchParams();
  const domain = sp.get("domain") ?? "routing_policies";
  const [row, setRow] = useState<PolicyRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setErr(null);
      try {
        const all = await fetchPolicies(domain as never);
        const found = all.find((r) => r.id === params.id) ?? null;
        if (!cancelled) setRow(found);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : "Failed to load policy");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id, domain]);

  if (loading) return <div className="p-6 text-sm text-text-muted">Loading policy…</div>;
  if (err) return <div className="p-6 text-sm text-red-600">{err}</div>;
  if (!row) return <EmptyState title="Policy not found" description="This policy version does not exist or is not accessible." />;

  const guidance: Record<string, { means: string; next: string; evidence: string }> = {
    DRAFT: { means: "Draft under authoring; not yet validated.", next: "Author runs linter/dry-run.", evidence: "Draft text + scope." },
    DRY_RUN_VERIFIED: { means: "Linter passed; dry-run attached.", next: "Approver publishes.", evidence: "Dry-run summary." },
    ACTIVE: { means: "Live and enforced.", next: "Archive/rollback on change.", evidence: "Approval record." },
    ARCHIVED: { means: "Retired; kept for audit.", next: "None.", evidence: "Archive reason." },
  };
  const g = guidance[row.status] ?? guidance.DRAFT;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 md:p-6">
      <PageHeader title={row.key} subtitle={`${row.domain} · v${row.version} · ${STATE_LABEL[row.status]}`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Version" value={`v${row.version}`} tone="neutral" />
        <KpiCard label="State" value={STATE_LABEL[row.status]} tone="info" />
        <KpiCard label="Author" value={row.createdByName ?? row.createdBy ?? "—"} tone="neutral" />
        <KpiCard label="Updated" value={new Date(row.effectiveFrom).toLocaleDateString()} tone="neutral" />
      </div>
      <section className="rounded-2xl border border-border bg-bg-surface p-4 space-y-2">
        <h2 className="text-sm font-bold text-text-primary">Lifecycle guidance</h2>
        <p className="text-xs text-text-secondary"><span className="font-semibold">What this stage means:</span> {g.means}</p>
        <p className="text-xs text-text-secondary"><span className="font-semibold">Who acts next:</span> {g.next}</p>
        <p className="text-xs text-text-secondary"><span className="font-semibold">Required evidence:</span> {g.evidence}</p>
      </section>
      <section className="rounded-2xl border border-border bg-bg-surface p-4 space-y-2">
        <h2 className="text-sm font-bold text-text-primary">Policy data</h2>
        <pre className="overflow-x-auto text-xs text-text-secondary">{JSON.stringify(row.data, null, 2)}</pre>
      </section>
      <section className="rounded-2xl border border-border bg-bg-surface p-4 space-y-2">
        <h2 className="text-sm font-bold text-text-primary">Effective window</h2>
        <p className="text-xs text-text-secondary">From: {new Date(row.effectiveFrom).toLocaleString()}</p>
        <p className="text-xs text-text-secondary">To: {row.effectiveTo ? new Date(row.effectiveTo).toLocaleString() : "—"}</p>
      </section>
    </div>
  );
}
