"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { WorkersView } from "../../_shared/WorkersView";
import { WorkforceDirectory } from "@/components/supervisor/WorkforceDirectory";

export default function WorkersPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Team", href: "/supervisor/team/workers" }, { label: "Workers & Security" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Supervise security guard personnel, verify on-duty station status, and allocate relief staff"
        contextLabel="Guard Personnel Roster"
        statusSummary="Active duty status of all perimeter guards, gate operators, and patrol personnel."
        why="Direct guard oversight ensures post accountability, verifies active terminal check-ins, and tracks worker contact details."
        primaryAction={{ label: "Shift Schedule", href: "/supervisor/team/shifts" }}
        secondaryAction={{ label: "Curfew Oversight", href: "/supervisor/team/curfew" }}
      />
      {/* Part 5.1 — searchable workforce directory with profile tabs. */}
      <WorkforceDirectory />
      <WorkersView />
      <DrillDownNav links={ [
  { href: "/supervisor/team/shifts", label: "Assignments" },
  { href: "/supervisor/team/posts", label: "Guard posts" },
  { href: "/supervisor/team/curfew", label: "Curfew" },
] } />
</div>
  );
}
