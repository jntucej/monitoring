"use client";

/**
 * /operator/stats/weekly — operator weekly hours and shift summary.
 * Consumes GET /api/operator/stats/weekly via OperatorWeeklyStats.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS, OperatorAlert } from "@/components/operator/shared/OperatorUI";
import { OperatorWeeklyStats } from "@/components/operator/OperatorWeeklyStats";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function WeeklyStatsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/stats/weekly", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view weekly stats.");
          } else {
            setError(`Failed to load weekly stats (HTTP ${r.status})`);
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
        title="Weekly Stats"
        subtitle="Your hours and shifts this week vs last week"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Stats", href: "/operator/stats" },
          { label: "Weekly", href: "/operator/stats/weekly" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Track your weekly hours, shifts, and trend vs last week"
        contextLabel="Weekly Activity"
        statusSummary="Hours, shifts, daily breakdown, and delta vs the prior week."
        why="Weekly stats help you and your supervisor track duty load."
        primaryAction={{ label: "My Stats", href: "/operator/stats" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load weekly stats</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <OperatorWeeklyStats />}
      <DrillDownNav
        links={[
          { href: "/operator/stats", label: "My Stats" },
          { href: "/operator/stats/weekly", label: "Weekly Stats" },
        ]}
      />
    </div>
  );
}
