"use client";
import Link from "next/link";

import { FeatureContextPage } from "@/components/dashboard/FeatureContextPage";
import { ReportsView } from "../_shared/ReportsView";

export default function ReportsPage() {
  return (
    <FeatureContextPage
      roleLabel="Gate Supervisor"
      purpose="Generate and analyze security reports, transit volumes, and curfew compliance metrics"
      contextLabel="Security & Transit Reports"
      statusSummary="Compile operational incident logs, guard shift audits, and institutional gate transit summaries."
      why="Audited reports help security leadership spot persistent perimeter breaches, late return clusters, and peak traffic hours."
      area="security"
      hierarchyHref="/supervisor/hierarchy"
      primaryAction={{ label: "Curfew Compliance", href: "/supervisor/team/curfew" }}
      secondaryActions={[
        { label: "Shift History", href: "/supervisor/shift/history" },
      ]}
      breakdownTitle="Security Post Distribution"
    >
      <ReportsView />
      {/* Drill-down navigation */}
      <div className="flex flex-wrap gap-2 pt-2">
        <Link href="/supervisor/home" className="text-xs text-action-primary underline">Home →</Link>
        <Link href="/supervisor/shift/live" className="text-xs text-action-primary underline">Live Shift →</Link>
        <Link href="/supervisor/team/posts" className="text-xs text-action-primary underline">Team Posts →</Link>
        <Link href="/supervisor/security" className="text-xs text-action-primary underline">Security →</Link>
        <Link href="/supervisor/reports" className="text-xs text-action-primary underline">Reports →</Link>
      </div>
    </FeatureContextPage>
  );
}
