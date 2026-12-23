"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { humanizeCode } from "@/lib/utils";
import { KVPairs, Timeline, InspectorButton } from "@/components/shared/EntityInspector";
import { ExternalLink, ChevronRight } from "lucide-react";
import type { DecisionView } from "@/app/api/principal/decisions/route";

/**
 * /principal/governance/audit — P19/P20: audit events open inline (not in a side panel) so the
 * full detail is visible on the page. The active event is rendered in a card above the list.
 */
export default function AuditPage() {
  const [active, setActive] = useState<DecisionView | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  const { data, loading } = useApiResource<{ success: boolean; data: { decisions: DecisionView[] } }>(
    "/api/principal/decisions?limit=50",
    { ttlMs: 30_000, enabled: true },
  );
  const rows = data?.data?.decisions ?? [];

  const handleSelect = (d: DecisionView) => {
    setActive(d);
    setShowDetail(true);
  };

  const activeSections = active ? (
    <div className="space-y-4">
      <section className="rounded-lg border border-border p-3">
        <h4 className="mb-2 text-xs font-semibold text-text-primary">Provenance</h4>
        <KVPairs
          items={[
            { label: "Operation", value: <span className="font-mono">{active.operation}</span> },
            { label: "Actor role", value: active.actor_role },
            { label: "Role context", value: <span className="capitalize">{humanizeCode(active.role_context)}</span> },
            { label: "Authority source", value: <span className="font-mono text-action-primary">{active.authority_source}</span> },
            { label: "Case", value: <span className="font-mono text-xs">{active.case_id}</span> },
          ]}
        />
      </section>
      <section className="rounded-lg border border-border p-3">
        <h4 className="mb-2 text-xs font-semibold text-text-primary">Reason</h4>
        <p className="text-xs text-text-secondary">{active.reason}</p>
      </section>
      <section className="rounded-lg border border-border p-3">
        <h4 className="mb-2 text-xs font-semibold text-text-primary">Timeline</h4>
        <Timeline
          items={[
            {
              label: "Decision recorded",
              time: new Date(active.timestamp).toLocaleString(),
              tone: "neutral",
            },
          ]}
        />
      </section>
      <div className="flex flex-wrap gap-2">
        <InspectorButton href="/principal/decisions" variant="ghost">
          <ExternalLink className="size-3.5" /> Decision ledger
        </InspectorButton>
        <InspectorButton href="/principal/escalations" variant="ghost">
          <ChevronRight className="size-3.5" /> Related escalations
        </InspectorButton>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      <PageHeader title="Audit Ledger" subtitle="Reconstruct why every consequential action happened — click any event to expand inline" />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Forensic audit ledger documenting every consequential administrative and security action"
        why="Forensic audit logging guarantees regulatory compliance, verifiable accountability, and transparency in administrative actions."
        contextLabel="Institutional Audit Ledger"
        statusSummary="Reconstruct reasons, actors, and timelines for every consequential campus action."
        primaryAction={{ label: "Governance Reports", href: "/principal/governance/reports" }}
        secondaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
      />

      {loading && <Loading />}
      {!loading && rows.length === 0 && <EmptyState title="No audit records" description="The institutional decision ledger is empty." />}

      {/* P19/P20: Inline detail card (visible on page, not side panel) */}
      {active && showDetail && (
        <div className="rounded-xl border border-action-primary/30 bg-bg-surface p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-semibold text-action-primary">{active.decision_no}</p>
              <p className="mt-0.5 text-xs text-text-muted">
                {active.operation} · {active.actor_role} · {new Date(active.timestamp).toLocaleString()}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowDetail(false)}
              className="rounded-lg border border-border px-2.5 py-1 text-xs text-text-muted hover:bg-bg-elevated"
            >
              Close
            </button>
          </div>
          {activeSections}
        </div>
      )}

      <div className="space-y-2">
        {rows.map((d) => (
          <article
            key={d.id}
            className={`surface-card p-3 text-xs cursor-pointer transition-colors ${
              active?.id === d.id ? "border border-action-primary bg-action-primary/5" : "hover:bg-bg-surface/60"
            }`}
            role="button"
            tabIndex={0}
            onClick={() => handleSelect(d)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") handleSelect(d);
            }}
          >
            <p className="font-mono text-text-primary">{d.decision_no}</p>
            <p className="mt-1 text-text-muted">
              {d.operation} by {humanizeCode(d.actor_role)} ({d.authority_source}) · {humanizeCode(d.role_context)}
            </p>
            <p className="mt-1 text-text-secondary max-w-[30rem] truncate">{d.reason}</p>
          </article>
        ))}
      </div>

    <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</div>
  );
}
