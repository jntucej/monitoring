"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { DepartmentWorkforceCard } from "@/components/hod/DepartmentWorkforceCard";
import { FacultyAttendanceView } from "../../_shared/FacultyAttendanceView";

export default function FacultyAttendancePage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Track departmental faculty check-ins, campus presence, and lecture attendance."
        why="Monitoring daily faculty presence ensures lecture schedule coverage and timely leave tracking."
        contextLabel="Faculty Attendance"
        statusTone="info"
        statusSummary="Monitor real-time teacher arrival logs, leaves, and lecture attendance compliance."
        primaryAction={{ label: "Faculty Directory", href: "/hod/faculty/directory" }}
        secondaryActions={[
          { label: "Today Overview", href: "/hod/home" },
          { label: "Approvals Queue", href: "/hod" },
        ]}
      />
      <PresenceKpiStrip candidateType="FACULTY" />
      <DepartmentWorkforceCard />
      <FacultyAttendanceView />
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
