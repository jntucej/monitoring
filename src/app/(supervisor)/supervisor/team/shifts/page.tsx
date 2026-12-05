"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { useState, Suspense } from "react";
import { WorkersView } from "../../_shared/WorkersView";
import { PostTimetableBoard } from "@/components/supervisor/PostTimetableBoard";
import { HierarchyDateSyncBar } from "@/components/nav/HierarchyDateSyncBar";
import { RosterSpatialToggle } from "@/components/shared/RosterSpatialToggle";
import { useRosterFocus } from "@/hooks/useRosterFocus";

function SpatialFocusBanner() {
  const { focusUserId, focusDate } = useRosterFocus();
  if (!focusUserId) return null;
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs dark:border-emerald-800 dark:bg-emerald-900/30">
      <span className="text-emerald-800 dark:text-emerald-200">
        <b>From Spatial Map:</b> focused on <code className="font-mono">{focusUserId}</code> · {focusDate}
      </span>
      <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Timeline Grid ↔ Spatial Map loop active</span>
    </div>
  );
}

export default function TeamShiftsPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  return (
    <div className="space-y-6">
      <Breadcrumbs
        items={[
          { label: "Supervisor", href: "/supervisor" },
          { label: "Team", href: "/supervisor/team/shifts" },
          { label: "Shift assignments" },
        ]}
      />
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
      <Suspense fallback={null}>
        <SpatialFocusBanner />
      </Suspense>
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
      <DrillDownNav links={ [
  { href: "/supervisor/team/workers", label: "Workers" },
  { href: "/supervisor/team/posts", label: "Guard posts" },
  { href: "/supervisor/team/curfew", label: "Curfew" },
  { href: "/supervisor/shift/live", label: "Live shift" },
] } />
</div>
  );
}
