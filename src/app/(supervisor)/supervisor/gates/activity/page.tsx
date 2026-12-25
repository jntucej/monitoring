"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { GateActivityView } from "../../_shared/GateActivityView";
import { GateEventsStream } from "@/components/supervisor/GateEventsStream";

export default function GateActivityPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Gates", href: "/supervisor/gates/activity" }, { label: "Activity" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Monitor live gate operations, entry and exit flow volumes, and guard post occupancy"
        contextLabel="Gate Activity Stream"
        statusSummary="Track real-time hourly movement counts and guard coverage across all supervised campus gates."
        why="Hourly movement streams reveal bottlenecked gates and allow dynamic redeployment of guard staff before surges accumulate."
        primaryAction={{ label: "Live Wall", href: "/supervisor/gates/live" }}
        secondaryAction={{ label: "Curfew Roster", href: "/supervisor/team/curfew" }}
      />
      <GateActivityView />
      {/* Part 9.1 — filtered live gate event stream (real movement_logs). */}
      <GateEventsStream />
      <DrillDownNav links={ [
  { href: "/supervisor/gates/live", label: "Live" },
  { href: "/supervisor/gates/wall", label: "Wall" },
  { href: "/supervisor/gates/monitoring", label: "Monitoring" },
] } />
</div>
  );
}
