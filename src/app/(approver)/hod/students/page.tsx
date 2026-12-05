"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { StudentDirectoryView } from "../_shared/StudentDirectoryView";

export default function StudentDirectoryPage() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Head of Department"
        purpose="Search and inspect department student rosters, enrollments, and academic standing."
        why="Inspecting student directories helps track semester progress, enrollment counts, and individual academic standings."
        contextLabel="Department Students"
        statusTone="info"
        statusSummary="Browse student records, registration statuses, and year-wise distributions."
        primaryAction={{ label: "Today Overview", href: "/hod/home" }}
        secondaryActions={[
          { label: "Approvals Queue", href: "/hod" },
          { label: "Department Classes", href: "/hod/classes" },
        ]}
      />
      <StudentDirectoryView />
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
