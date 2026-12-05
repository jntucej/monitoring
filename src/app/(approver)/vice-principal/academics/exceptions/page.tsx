"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ExceptionsView } from "../../_shared/ExceptionsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Vice Principal"
        purpose="Institutional academic exception audit, curriculum deviation tracking, and attendance shortfalls"
        why="Tracking academic exceptions identifies students needing curriculum remediation, course waivers, or attendance intervention."
        contextLabel="Academic Exceptions Queue"
        statusSummary="Investigate course prerequisite waivers, timetable conflicts, and academic standing exceptions."
        severity="warn"
        primaryAction={{ label: "Attendance Exceptions", href: "/vice-principal/attendance-exceptions" }}
        secondaryAction={{ label: "Department Performance", href: "/vice-principal/department-performance" }}
      />
      <ExceptionsView />
    <DrillDownNav links={[
  { href: "/vice-principal", label: "Approvals" },
  { href: "/vice-principal/home", label: "Today" },
  { href: "/vice-principal/approvals/escalated", label: "Escalated" },
  { href: "/vice-principal/academics/departments", label: "Departments" }
]} />
</div>
  );
}
