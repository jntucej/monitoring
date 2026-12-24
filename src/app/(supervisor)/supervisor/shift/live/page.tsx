"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { ShiftLiveView } from "../../_shared/ShiftLiveView";
import { LiveOccupancyBoard } from "@/components/supervisor/LiveOccupancyBoard";
import { SupervisorCommandCentre } from "@/components/supervisor/SupervisorCommandCentre";

export default function ShiftLivePage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Shift", href: "/supervisor/shift/live" }, { label: "Live shift" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Live shift tracking, active guard allocations, and real-time station roster monitoring"
        contextLabel="Active Shift Operations"
        statusSummary="Monitor current guard post coverage, station check-ins, and shift duration countdowns."
        why="Tracking guard presence in real time prevents unmanned perimeter posts and manages meal or relief rotations smoothly."
        primaryAction={{ label: "Shift Handover", href: "/supervisor/shift/handover" }}
        secondaryAction={{ label: "Guard Roster", href: "/supervisor/team/shifts" }}
      />
      <PresenceKpiStrip candidateType="OPERATOR" />
      {/* Part 2 — central live post-occupancy board (server-computed states,
          live elapsed timers, handover QR, filters). */}
      <LiveOccupancyBoard />
      {/* Part 6 — command dashboard: quick actions, deduplicated alert feed,
          assistance dispatch centre. */}
      <SupervisorCommandCentre />
      <ShiftLiveView />
      <DrillDownNav links={ [
  { href: "/supervisor/shift/handover", label: "Handover" },
  { href: "/supervisor/shift/history", label: "History" },
  { href: "/supervisor/team/shifts", label: "Assignments" },
  { href: "/supervisor/team/posts", label: "Guard posts" },
] } />
</div>
  );
}
