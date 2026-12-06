"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { EscalationsView } from "../../_shared/EscalationsView";
import { DepartmentFeedbackPanel } from "@/components/supervisor/DepartmentFeedbackPanel";

export default function EscalationsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Response", href: "/supervisor/response/escalations" }, { label: "Escalations" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Resolve security and transit exceptions escalated directly from frontline gate operators"
        contextLabel="Gate Escalations"
        statusSummary="Triage escalated transit exceptions, override lockouts, and authorize manual student clearances."
        why="Direct supervisor intervention resolves blocked gate queues when students have valid exceptional permissions."
        severity="warn"
        primaryAction={{ label: "Incident Log", href: "/supervisor/response/incidents" }}
        secondaryAction={{ label: "Active Gates", href: "/supervisor/gates/live" }}
      />
      <EscalationsView />
      <DepartmentFeedbackPanel />
      <DrillDownNav links={ [
  { href: "/supervisor/response/incidents", label: "Incidents" },
  { href: "/supervisor/response/exceptions", label: "Exceptions" },
  { href: "/supervisor/gates/live", label: "Live Gates" },
  { href: "/supervisor/security", label: "Security ops" },
] } />
</div>
  );
}
