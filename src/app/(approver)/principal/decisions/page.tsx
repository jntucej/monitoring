"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

import Link from "next/link";
import { useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { PageHeader } from "@/components/principal/shared/PrincipalPageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { PageLoading as Loading } from "@/components/shared/LoadingStates";
import { formatDateTime, humanizeCode } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import type { DecisionView } from "@/app/api/principal/decisions/route";

interface DecisionsResponse {
  decisions: DecisionView[];
  total: number;
}

/**
 * /principal/decisions — the decision ledger register.
 * Each row links out to /principal/decisions/[id] for the full record.
 */
export default function DecisionsPage() {
  const { data, loading } = useApiResource<DecisionsResponse>(
    "/api/principal/decisions?limit=100",
    { ttlMs: 30_000, enabled: true },
  );
  const rows = data?.decisions ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Decision Ledger"
        subtitle="Every consequential institutional action — open any record for its full page"
      />
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Immutable institutional decision ledger recording all executive determinations with proof of provenance"
        why="An immutable decision ledger ensures institutional accountability, audit readiness, and verifiable action provenance."
        contextLabel="Executive Decision Ledger"
        statusSummary={`${rows.length} decision records in the register.`}
        primaryAction={{ label: "Audit Ledger", href: "/principal/governance/audit" }}
        secondaryAction={{ label: "Command Center", href: "/principal" }}
      />

      {loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No decisions recorded"
          description="The decision ledger is empty. Decisions appear here as consequential actions are taken."
        />
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-border text-left text-text-muted">
                <th className="px-3 py-2.5 font-medium">Decision</th>
                <th className="px-3 py-2.5 font-medium">Operation</th>
                <th className="px-3 py-2.5 font-medium">Actor</th>
                <th className="px-3 py-2.5 font-medium">Authority</th>
                <th className="px-3 py-2.5 font-medium">Result</th>
                <th className="px-3 py-2.5 font-medium">When</th>
                <th className="px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr
                  key={d.id}
                  className="border-b border-border-1 last:border-0"
                >
                  <td className="px-3 py-2.5 font-mono text-text-primary">
                    {d.decision_no}
                  </td>
                  <td className="px-3 py-2.5 text-text-secondary">{d.operation}</td>
                  <td className="px-3 py-2.5 text-text-secondary">
                    <span className="capitalize">{humanizeCode(d.actor_role)}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-text-muted">
                    {d.authority_source}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className="rounded-full bg-bg-elevated px-2 py-0.5 text-[11px] capitalize">
                      {d.resulting_state ?? "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-text-muted">
                    {formatDateTime(d.timestamp)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <Link
                      href={`/principal/decisions/${d.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-action-primary hover:underline"
                    >
                      Full record
                      <ChevronRight className="size-3.5" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/principal", label: "Command Center" },
          { href: "/principal/governance/audit", label: "Audit Ledger" },
          { href: "/principal/escalations", label: "Escalations" },
          { href: "/principal/attention", label: "Attention Queue" },
        ]}
      />
    </div>
  );
}
