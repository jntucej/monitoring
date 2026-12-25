"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { Breadcrumbs } from "@/components/shared/Breadcrumbs";
import { EscalationsView } from "../../_shared/EscalationsView";
import { ExceptionsCentre } from "@/components/supervisor/ExceptionsCentre";

export default function ExceptionsPage() {
  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Supervisor", href: "/supervisor" }, { label: "Response", href: "/supervisor/response/exceptions" }, { label: "Exceptions" }]} />

      <ContextSituationBar
        roleLabel="Gate Supervisor"
        purpose="Audit policy deviations, pass mismatch warnings, and transit exception logs"
        contextLabel="Policy Exceptions Queue"
        statusSummary="Review automated access rejections, suspicious repeat scans, and perimeter policy exceptions."
        why="Auditing automated access rejections prevents pass tampering, tailgating, and repeated expired-pass attempts."
        severity="warn"
        primaryAction={{ label: "Escalations Queue", href: "/supervisor/response/escalations" }}
        secondaryAction={{ label: "Security Incidents", href: "/supervisor/response/incidents" }}
      />
      {/* Part 11 — real gate-exception data (corrections + repeat scans). */}
      <ExceptionsCentre />
      <EscalationsView />
      <DrillDownNav links={ [
  { href: "/supervisor/response/escalations", label: "Escalations" },
  { href: "/supervisor/response/incidents", label: "Incidents" },
] } />
</div>
  );
}
