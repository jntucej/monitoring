"use client";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { FacultyDirectoryView } from "../../_shared/FacultyDirectoryView";
import { FacultyAssignmentPanel } from "@/components/hod/FacultyAssignmentPanel";

export default function FacultyDirectoryPage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="View faculty profiles AND assign faculty to classes/subjects."
        why="Correct subject mapping ensures balanced workloads and clear ownership per course."
        contextLabel="Faculty Directory & Assignments"
        statusTone="info"
        statusSummary="View profiles + assign faculty to subjects/classes."
        primaryAction={{ label: "Faculty Attendance", href: "/hod/faculty/attendance" }}
        secondaryActions={[
          { label: "Classes", href: "/hod/classes" },
          { label: "Schedule", href: "/hod/schedule" },
        ]}
      />
      <FacultyDirectoryView />
      <FacultyAssignmentPanel />
    </div>
  );
}
