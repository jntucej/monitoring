"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";
import { GatesView } from "../../_shared/GatesView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Executive oversight of all campus access gates, perimeter security staffing, and transit flow"
        why="Centralized CEJOS monitoring prevents unauthorized perimeter access and balances transit flow across campus entry points."
        contextLabel="Campus Gates Command"
        statusSummary="Monitor real-time guard staffing, gate operational states, and entry/exit transit rates."
        primaryAction={{ label: "Security Incidents", href: "/principal/operations/incidents" }}
        secondaryAction={{ label: "Hostel Oversight", href: "/principal/operations/hostel" }}
      />
      <GateMonitorConsole role="principal" />
      <PresenceKpiStrip candidateType="OPERATOR" />
      <GatesView />
    <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</div>
  );
}
