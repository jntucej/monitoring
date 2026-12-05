"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApprovalsView } from "../../_shared/ApprovalsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Review institutional approval requests delegated to your desk from vice principals or wardens"
        why="Delegated items require prompt resolution so lower-tier authorities and students remain unblocked on operational requests."
        contextLabel="Delegated Approvals"
        statusSummary="Monitor workflow requests delegated for executive review and determination."
        primaryAction={{ label: "Pending Approvals", href: "/principal/approvals" }}
        secondaryAction={{ label: "Decision Ledger", href: "/principal/decisions" }}
      />
      <ApprovalsView status="DELEGATED" title="Delegated to you" />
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
