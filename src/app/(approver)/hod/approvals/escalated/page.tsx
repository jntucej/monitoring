"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApproverDecisionQueue } from "@/components/approver/ApproverDecisionQueue";
import { ApprovalsView } from "../../_shared/ApprovalsView";

export default function EscalatedApprovalsPage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Address high-priority and escalated approvals forwarded from faculty or security gates."
        why="Escalated permissions involve boundary breaches or strict deadlines requiring immediate department head intervention."
        contextLabel="Escalated Approvals"
        statusTone="warn"
        statusSummary="Expedite escalated and SLA-breached requests requiring department head intervention."
        primaryAction={{ label: "Pending Queue", href: "/hod" }}
        secondaryActions={[
          { label: "Today Overview", href: "/hod/home" },
          { label: "Faculty Directory", href: "/hod/faculty/directory" },
        ]}
      />
      <ApproverDecisionQueue
        roleLabel="HOD"
        forwardLabel="Forward to Vice Principal"
        relatedHref="/hod/approvals/pending"
        relatedLabel="Pending Queue"
      />
      <ApprovalsView status="ESCALATED" title="Escalated to you" />
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</div>
  );
}
