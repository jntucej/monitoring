"use client";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useState } from "react";
import { WorkersView } from "../../_shared/WorkersView";
import { PostTimetableBoard } from "@/components/supervisor/PostTimetableBoard";
import { HierarchyDateSyncBar } from "@/components/nav/HierarchyDateSyncBar";
import { RosterSpatialToggle } from "@/components/shared/RosterSpatialToggle";

export default function TeamShiftsPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-neutral-500 dark:text-zinc-400">
          Shift Scheduling · Gate Supervisor · <b>{date}</b>
        </div>
        {/* Bidirectional roster <-> spatial toggle (Area 3: security) */}
        <RosterSpatialToggle
          area="security"
          preserveParams={{ date, role: "supervisor" }}
          focusLabel="Security Supervisor"
        />
      </div>
      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Plan, schedule, and balance security guard coverage across campus posts and gates"
        contextLabel="Shift Scheduling Board"
        statusSummary="Manage guard timetables, post coverage allocations, and resolve vacant perimeter stations."
        why="Balancing guard rotations across peak hours avoids guard fatigue and guarantees mandatory multi-operator coverage."
        primaryAction={{ label: "Workers Roster", href: "/supervisor/team/workers" }}
        secondaryAction={{ label: "Curfew Roster", href: "/supervisor/team/curfew" }}
      />
      <HierarchyDateSyncBar
        role="supervisor"
        snapshot={{
          date,
          presetApplied: "Standard Shift Roster",
          activeOverridesCount: 0,
          uncoveredPostsCount: 0,
          dispatchedGuardsCount: 0,
          pendingStageApprovalsCount: 0,
          urgentEscalationsCount: 0,
          lastSyncedAt: new Date().toISOString(),
        }}
        onDateChange={setDate}
      />
      <PostTimetableBoard assignments={[]} incidents={[]} />
      <WorkersView />
    </div>
  );
}
