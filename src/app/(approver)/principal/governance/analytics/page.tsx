"use client";

import { AlyzeAnalyticsDashboard } from "@/components/analytics/AlyzeAnalyticsDashboard";

/**
 * /principal/governance/analytics — read-only executive governance view.
 * No drill-down, no diagnostic tools, no raw logs.
 */
export default function PrincipalGovernanceAnalyticsPage() {
  return (
    <AlyzeAnalyticsDashboard mode="principal" canDrillDown={false} />
  );
}
