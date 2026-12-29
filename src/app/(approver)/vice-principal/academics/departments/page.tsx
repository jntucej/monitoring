"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { VpWeeklyTimetable } from "@/components/vp/VpWeeklyTimetable";
import { VpStaffPresence } from "@/components/vp/VpStaffPresence";
import { DepartmentsView } from "../../_shared/DepartmentsView";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Vice Principal"
        purpose="Monitor academic departments, faculty allocations, and instructional metrics"
        why="Monitoring departmental instructional delivery and faculty allocations ensures high educational quality across curricula."
        contextLabel="Academic Departments Register"
        statusSummary="Review department performance indicators, HOD staffing status, and student rosters."
        primaryAction={{
          label: "Academic Exceptions",
          href: "/vice-principal/academics/exceptions",
        }}
        secondaryAction={{
          label: "Performance Overview",
          href: "/vice-principal/department-performance",
        }}
      />
      <VpWeeklyTimetable />
      <VpStaffPresence />
      <DepartmentsView />
      <DrillDownNav
        links={[
          { href: "/vice-principal", label: "Approvals" },
          { href: "/vice-principal/home", label: "Today" },
          { href: "/vice-principal/approvals/escalated", label: "Escalated" },
          {
            href: "/vice-principal/academics/departments",
            label: "Departments",
          },
        ]}
      />
    </div>
  );
}
