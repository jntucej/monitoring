"use client";

/**
 * /operator/stats/exit-reasons — exit reason breakdown for the operator's shifts.
 * Consumes GET /api/operator/stats/exit-reasons via ExitReasonsPanel.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS, OperatorAlert } from "@/components/operator/shared/OperatorUI";
import { ExitReasonsPanel } from "@/components/operator/ExitReasonsPanel";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function ExitReasonsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/stats/exit-reasons", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view exit-reason stats.");
          } else {
            setError(`Failed to load exit reasons (HTTP ${r.status})`);
          }
          setLoading(false);
          return;
        }
        const j = await r.json();
        if (!cancelled) setLoading(!j?.success);
      } catch {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Exit Reasons"
        subtitle="Breakdown of why students left campus, grouped by reason and gate"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Stats", href: "/operator/stats" },
          { label: "Exit Reasons", href: "/operator/stats/exit-reasons" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Review exit-reason analytics to spot patterns at your gate"
        contextLabel="Exit-Reason Analytics"
        statusSummary="Totals, period-over-period delta, and per-reason / per-gate breakdown for the selected period."
        why="Understanding exit reasons helps staff gates and plan curfew windows."
        primaryAction={{ label: "My Stats", href: "/operator/stats" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load exit reasons</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <ExitReasonsPanel />}
      <DrillDownNav
        links={[
          { href: "/operator/stats", label: "My Stats" },
          { href: "/operator/stats/exit-reasons", label: "Exit Reasons" },
        ]}
      />
    </div>
  );
}
