"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";

import { GateActivityView } from "../../_shared/GateActivityView";

export default function GateLivePage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Gates", href: "/supervisor/gates/live" }, { label: "Live status" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Real-time perimeter surveillance, telemetry monitoring, and gate post activity"
        contextLabel="Live Gate Operations"
        statusSummary="Monitor active gate telemetry, guard station occupancy, and live transit events."
        why="Instant gate telemetry verifies that optical readers, turnstiles, and emergency overrides are online across all portals."
        primaryAction={{ label: "Gate Wall Grid", href: "/supervisor/gates/wall" }}
        secondaryAction={{ label: "Hourly Activity", href: "/supervisor/gates/activity" }}
      />
      <GateActivityView />
      {/* Export CSV button */}
      <button
        onClick={() => window.open("/api/movements/csv", "_blank")}
        className="inline-flex items-center gap-2 px-3 py-1.5 text-sm rounded-md border border-border bg-bg-surface hover:bg-surface-2 transition-colors"
      >
        Export CSV
      </button>
      {/* Security domain map — locked to the security area (no 5-tab
          switcher). Live data via GET /api/org-map?area=security. */}
      <DrillDownNav links={ [
  { href: "/supervisor/gates/wall", label: "Wall" },
  { href: "/supervisor/gates/activity", label: "Activity" },
  { href: "/supervisor/gates/monitoring", label: "Monitoring" },
  { href: "/supervisor/response/escalations", label: "Escalations" },
  { href: "/supervisor/home", label: "Home" },
] } />
</div>
  );
}
