"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { Suspense } from "react";
import { ShiftHandoverView } from "../../_shared/ShiftHandoverView";
import { HandoverCentre } from "@/components/supervisor/HandoverCentre";

export default function ShiftHandoverPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Shift", href: "/supervisor/shift/handover" }, { label: "Handover" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Facilitate seamless operational briefing, outstanding issue transfer, and shift sign-off"
        contextLabel="Shift Handover Console"
        statusSummary="Document unresolved security items, ongoing gate maintenance, and brief incoming shift leadership."
        why="Structured handovers prevent security gaps between shift transitions and transfer pending investigations to incoming officers."
        primaryAction={{ label: "Live Shift Desk", href: "/supervisor/shift/live" }}
        secondaryAction={{ label: "Shift History", href: "/supervisor/shift/history" }}
      />
      {/* Part 4 — dedicated handover management centre (two-person QR,
          timeline, supervisor override). HandoverCentre reads useSearchParams,
          so it must render inside a client boundary. */}
      <Suspense fallback={null}>
        <HandoverCentre />
      </Suspense>
      <ShiftHandoverView />
      <DrillDownNav links={ [
  { href: "/supervisor/shift/live", label: "Live" },
  { href: "/supervisor/shift/history", label: "History" },
  { href: "/supervisor/team/shifts", label: "Assignments" },
] } />
</div>
  );
}
