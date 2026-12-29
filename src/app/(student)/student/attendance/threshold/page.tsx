"use client";

/**
 * /student/attendance/threshold — attendance band and condonation eligibility.
 * Consumes GET /api/student/attendance/threshold.
 */
import { AttendanceThresholdMeter } from "@/components/student/AttendanceThresholdMeter";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function AttendanceThresholdPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">
        Attendance Threshold
      </h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Check your attendance band, hall ticket lock status, and condonation eligibility"
        contextLabel="Attendance Band & Condonation"
        statusSummary="Aggregate percentage, condonation minimum, hall ticket lock state, and whether a condonation remedy is available."
        why="Falling below the threshold locks your hall ticket; condonation can unlock it when grounds are verified."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <AttendanceThresholdMeter />
      <DrillDownNav
        links={[
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
