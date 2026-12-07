"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ExceptionsView } from "../../_shared/ExceptionsView";
import { TodayClassAttendance } from "./TodayClassAttendance";

export default function Page() {
  return (
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Institutional attendance compliance monitoring, chronic absenteeism review, and debarment oversight"
        why="Tracking institutional attendance deficits identifies chronic absenteeism early and informs exam debarment decisions."
        contextLabel="Attendance Exceptions Register"
        statusSummary="Review institutional attendance thresholds, student shortage warnings, and condonation appeals."
        severity="warn"
        primaryAction={{ label: "People Directory", href: "/principal/people" }}
        secondaryAction={{ label: "Departments", href: "/principal/people/departments" }}
      />
      {/* Today's per-class attendance rollup (enrolled / present / absent / %) */}
      <TodayClassAttendance />
      <ExceptionsView />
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
