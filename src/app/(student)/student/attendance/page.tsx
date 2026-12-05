"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, lazy } from "react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const StudentAttendancePage = lazy(
  () => import("@/components/student/StudentAttendancePage")
);

export default function AttendancePage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <ContextSituationBar
        roleLabel="Student"
        purpose="Monitor overall attendance rate, safe skips, class schedule, and file attendance disputes"
        contextLabel="Attendance & Safe Skips"
        statusSummary="Track your semester class attendance against requirements, review daily logs, and file period disputes."
        why="Maintaining at least 75% attendance prevents exam debarment. Use Safe Skips to plan leaves safely or file a dispute if marked absent by mistake."
        primaryAction={{ label: "Attendance Calendar", href: "/student/attendance-calendar" }}
        secondaryAction={{ label: "Gate Scan Log", href: "/student/history" }}
        secondaryActions={[
          { label: "Session overview", href: "/student/session-overview" },
          { label: "Session distribution", href: "/student/session-distribution" },
          { label: "File attendance dispute", href: "/student/attendance/dispute" },
        ]}
      />
      <Suspense fallback={null}>
        <StudentAttendancePage />
      </Suspense>      <DrillDownNav links={[
  { href: "/student/academics", label: "Academics" },
  { href: "/student/attendance", label: "Attendance" },
  { href: "/student/session-overview", label: "Session Overview" },
  { href: "/student/session-distribution", label: "Distribution" },
  { href: "/student/attendance/dispute", label: "Dispute" },
]} />

    </div>
  );
}
