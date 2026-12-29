"use client";

/**
 * /operator/recent-scans/summary — operator's recent scan shift summary.
 * Consumes GET /api/operator/recent-scans/summary via RecentScansShiftSummary.
 */
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS, OperatorAlert } from "@/components/operator/shared/OperatorUI";
import { RecentScansShiftSummary } from "@/components/operator/RecentScansShiftSummary";
import { useState, useEffect } from "react";
import { getAuthHeaders } from "@/lib/utils";

export default function RecentScansSummaryPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/operator/recent-scans/summary", {
          headers: getAuthHeaders(),
          cache: "no-store",
        });
        if (!r.ok) {
          if (r.status === 401 || r.status === 403) {
            setError("Not authorised to view recent scans.");
          } else {
            setError(`Failed to load recent scans (HTTP ${r.status})`);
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
        title="Recent Scans"
        subtitle="Your shift scan summary: entries, exits, hourly and per-gate breakdown"
        breadcrumb={[
          { label: "Desk", href: "/operator" },
          { label: "Transactions", href: "/operator/transactions" },
          { label: "Recent Scans", href: "/operator/recent-scans/summary" },
        ]}
      />
      <ContextSituationBar
        roleLabel="Operator"
        purpose="Review your shift's scan activity: totals, hourly breakdown, and per-gate activity"
        contextLabel="Recent Scan Summary"
        statusSummary="Entries, exits, total, period-over-period delta, plus hourly and per-gate tables."
        why="Shift summary helps operators reconcile their gate activity at end of shift."
        primaryAction={{ label: "Transactions", href: "/operator/transactions" }}
      />
      {error && (
        <OperatorAlert tone="danger">
          <p className="font-semibold text-sm">Unable to load recent scans</p>
          <p className="text-[11px]">{error}</p>
        </OperatorAlert>
      )}
      {loading && !error && <OperatorPageLoading />}
      {!loading && !error && <RecentScansShiftSummary />}
      <DrillDownNav
        links={[
          { href: "/operator/transactions", label: "Transactions" },
          { href: "/operator/recent-scans/summary", label: "Recent Scans" },
        ]}
      />
    </div>
  );
}
