"use client";

import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PrincipalWeeklyTimetable } from "@/components/principal/PrincipalWeeklyTimetable";
import { VpStaffPresence } from "@/components/vp/VpStaffPresence";

/**
 * Principal academics — campus-wide weekly timetable: which classes are running
 * now and which are scheduled this week, grouped by department and class.
 * Data comes from the single shared API /api/vp/academics/schedule
 * (accessible to principal/admin/sysadmin) via <PrincipalWeeklyTimetable />.
 */
export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Monitor the weekly timetable across all departments — which classes are running now and which are scheduled."
        why="A campus-wide timetable view lets the principal spot overload, gaps, substitute coverage, and holiday conflicts across departments."
        contextLabel="Campus Timetable"
        statusSummary="Department/class grid for the selected week with live in-progress and upcoming periods."
        primaryAction={{
          label: "Vice Principal Academics",
          href: "/vice-principal/academics/departments",
        }}
        secondaryAction={{
          label: "Operations Overview",
          href: "/principal/operations",
        }}
      />
      <PrincipalWeeklyTimetable />
      <VpStaffPresence />
      <DrillDownNav
        links={[
          { href: "/principal", label: "Home" },
          { href: "/principal/operations", label: "Operations" },
          {
            href: "/vice-principal/academics/departments",
            label: "VP Academics",
          },
        ]}
      />
    </div>
  );
}
