"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { TeamCurfewView } from "../../_shared/TeamCurfewView";
import { TeamCurfewCentre } from "@/components/supervisor/TeamCurfewCentre";

export default function TeamCurfewPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Team", href: "/supervisor/team/curfew" }, { label: "Curfew" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Enforce campus curfew policies, track overnight student transit, and flag late returns"
        contextLabel="Hostel Curfew Oversight"
        statusSummary="Live monitoring of student curfew windows, overdue returns, and security sweep coordination."
        why="Late return alerts help wardens and supervisors initiate safety checks before curfews close for the night."
        severity="warn"
        primaryAction={{ label: "Workers on Post", href: "/supervisor/team/workers" }}
        secondaryAction={{ label: "Shift Schedule", href: "/supervisor/team/shifts" }}
      />
      {/* Part 11 — real curfew data (student_curfew_scores + overnight
          occupancy) with late/violation/low-score filters. */}
      <TeamCurfewCentre />
      <TeamCurfewView />
      <DrillDownNav links={ [
  { href: "/supervisor/team/workers", label: "Workers" },
  { href: "/supervisor/team/shifts", label: "Assignments" },
] } />
</div>
  );
}
