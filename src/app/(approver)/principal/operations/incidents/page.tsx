"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { IncidentsView } from "../../_shared/IncidentsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Investigate campus-wide security incidents, perimeter breaches, and disciplinary emergencies"
        why="Prompt incident investigation mitigates campus security vulnerabilities and ensures student disciplinary matters are handled fairly."
        contextLabel="Security Incidents Center"
        statusSummary="Review serious institutional incident reports, coordinate emergency actions, and audit investigations."
        severity="critical"
        primaryAction={{ label: "Emergency Command", href: "/principal/emergency" }}
        secondaryAction={{ label: "Case Register", href: "/principal/cases" }}
      />
      <IncidentsView />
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
