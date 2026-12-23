"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { displayId, formatDateTime } from "@/lib/utils";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import type { AttentionItemRow } from "@/lib/institutional/attention";

const SEV_ORDER: Record<string, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };

export default function AttentionPage() {
  const { data, loading } = useApiResource<{ success: boolean; data: { items: AttentionItemRow[]; total: number } }>(
    "/api/principal/attention?limit=50",
    { ttlMs: 15_000 },
  );
  const items = (data?.data?.items ?? []).slice().sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]);

  const sevChip = (sev: string) => {
    const map: Record<string, string> = {
      CRITICAL: "bg-red-500/15 text-red-600",
      WARNING: "bg-amber-500/15 text-amber-600",
      INFO: "bg-sky-500/15 text-sky-600",
    };
    return <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${map[sev] ?? "bg-bg-elevated text-text-muted"}`}>{sev}</span>;
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Institutional Attention"
        subtitle="What requires your decision — compressed, not raw"
      />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Institutional attention register highlighting urgent, overdue, and high-impact matters"
        why="The attention queue prioritizes high-impact institutional incidents, pending disciplinary actions, and emergency alerts."
        contextLabel="Institutional Attention Queue"
        statusSummary={items.length > 0 ? `${items.length} critical items requiring your immediate executive intervention.` : "All institutional attention items cleared."}
        severity={items.some((i) => i.severity === "CRITICAL") ? "critical" : items.length > 0 ? "warn" : "ok"}
        primaryAction={{ label: "Command Center", href: "/principal" }}
        secondaryAction={{ label: "Escalations Queue", href: "/principal/escalations" }}
      />
      {loading && <Loading />}
      {!loading && items.length === 0 && <EmptyState title="Nothing requires attention" description="The executive attention queue is clear." />}
      <div className="space-y-3">
        {items.map((i) => (
          <section key={i.id} className="surface-card p-4 space-y-3">
            <header className="flex items-start gap-3">
              {sevChip(i.severity)}
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-medium text-text-primary">{i.title}</h2>
                <p className="mt-0.5 text-xs text-text-muted">{i.detail}</p>
              </div>
            </header>
            {i.recommended_action && (
              <div className="rounded-lg bg-bg-elevated px-3 py-2">
                <span className="text-[11px] font-medium text-text-muted">Suggested action</span>
                <p className="text-xs text-text-secondary">{i.recommended_action}</p>
              </div>
            )}
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:grid-cols-4">
              <div>
                <dt className="text-text-muted">Source</dt>
                <dd className="font-mono text-[11px]">{i.source_kind} · {displayId(i.source_id, "?")}</dd>
              </div>
              {i.case_id && (
                <div>
                  <dt className="text-text-muted">Case</dt>
                  <dd><span className="font-mono text-[11px]">{displayId(i.case_id, "?")}</span></dd>
                </div>
              )}
              <div>
                <dt className="text-text-muted">Raised</dt>
                <dd>{formatDateTime(i.created_at)}</dd>
              </div>
              {i.expires_at && (
                <div>
                  <dt className="text-text-muted">Expires</dt>
                  <dd>{formatDateTime(i.expires_at)}</dd>
                </div>
              )}
            </dl>
            {(i.case_id || !i.case_id) && (
              <div className="flex flex-wrap gap-2 pt-1">
                {i.case_id ? (
                  <Link
                    href={`/principal/cases/${i.case_id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-text-inverted hover:opacity-90"
                  >
                    <ExternalLink className="size-3.5" /> Open Case Record
                  </Link>
                ) : null}
                <Link
                  href="/principal/escalations"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
                >
                  <ExternalLink className="size-3.5" /> Escalations
                </Link>
              </div>
            )}
          </section>
        ))}
      </div>

      <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/cases", label: "Cases" },
  { href: "/principal/operations", label: "Operations" }
]} />
</div>
  );
}
