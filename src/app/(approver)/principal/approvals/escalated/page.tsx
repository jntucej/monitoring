"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApprovalsView } from "../../_shared/ApprovalsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Final executive review for high-risk exceptions, emergency passes, and policy escalations"
        why="Escalated permissions involve boundary exceptions, disciplinary flags, or institutional risks requiring executive sign-off."
        contextLabel="Escalated Approvals Queue"
        statusSummary="Executive adjudication queue for tickets escalated past standard departmental thresholds."
        severity="warn"
        primaryAction={{ label: "Attention Queue", href: "/principal/attention" }}
        secondaryAction={{ label: "Overdue Approvals", href: "/principal/approvals/overdue" }}
      />
      <ApprovalsView status="ESCALATED" title="Escalated to you" />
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
