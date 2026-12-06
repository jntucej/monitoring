"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AcademicDayStatus } from "@/components/shared/AcademicDayStatus";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ApprovalsView } from "./_shared/ApprovalsView";


export default function PendingApprovalsPage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Review and adjudicate pending student permissions and department requests."
        why="HOD endorsement is required for multi-day leaves, academic exemptions, and external project permissions."
        contextLabel="Pending Approvals"
        statusTone="info"
        statusSummary="Evaluate student leave, pass, and permission requests waiting for HOD approval."
        primaryAction={{ label: "Escalated Queue", href: "/hod/approvals/escalated" }}
        secondaryActions={[
          { label: "Today Overview", href: "/hod/home" },
          { label: "Faculty Directory", href: "/hod/faculty/directory" },
        ]}
      />
      <AcademicDayStatus />
      <ApprovalsView status="PENDING" title="Pending approvals" />

      <DrillDownNav links={[
        { href: "/hod/home", label: "Home" },
        { href: "/hod/approvals", label: "Approvals" },
        { href: "/hod/faculty/directory", label: "Faculty" },
        { href: "/hod/faculty/attendance", label: "Faculty Attendance" },
        { href: "/hod/students", label: "Students" },
        { href: "/hod/classes", label: "Classes" }
      ]} />
    </div>
  );
}
