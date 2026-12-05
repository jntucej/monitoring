"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApproverDecisionQueue } from "@/components/approver/ApproverDecisionQueue";
import { ApprovalsView } from "../../_shared/ApprovalsView";

export default function HodPendingPage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Review and adjudicate pending student permissions and department requests."
        why="Adjudicating pending department approvals prevents student schedule blockers and enforces academic gate requirements."
        contextLabel="Pending Approvals"
        statusTone="info"
        statusSummary="Evaluate student leave, pass, and permission requests waiting for HOD approval."
        primaryAction={{ label: "Escalated Queue", href: "/hod/approvals/escalated" }}
        secondaryActions={[
          { label: "Today Overview", href: "/hod/home" },
          { label: "Faculty Directory", href: "/hod/faculty/directory" },
        ]}
      />
      <ApproverDecisionQueue
        roleLabel="HOD"
        forwardLabel="Forward to Vice Principal"
        relatedHref="/hod/approvals/escalated"
        relatedLabel="Escalated Queue"
      />
      <ApprovalsView status="PENDING" title="Pending approvals" />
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
