"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DepartmentsView } from "../../_shared/DepartmentsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Institutional oversight of academic and administrative departments, HOD leadership, and staff strength"
        why="Departmental organization reviews maintain academic standards, appropriate staffing ratios, and effective leadership structures."
        contextLabel="Departmental Organization"
        statusSummary="Examine department profiles, faculty counts, student enrollments, and academic performance."
        primaryAction={{ label: "Assignment Tree", href: "/principal/people/assignment-tree" }}
        secondaryAction={{ label: "Attendance Exceptions", href: "/principal/people/attendance" }}
      />
      <DepartmentsView />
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
