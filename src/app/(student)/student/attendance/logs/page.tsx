"use client";

/**
 * /student/attendance/logs — personal attendance evidence log.
 * Consumes GET /api/student/attendance/logs.
 */
import { StudentAttendanceLogs } from "@/components/student/StudentAttendanceLogs";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function AttendanceLogsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Attendance Logs</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Immutable attendance evidence: check-in/out, RFID reader, source, sync state, and dispute history"
        contextLabel="Attendance Evidence Log"
        statusSummary="One row per attendance record for you, joined with any attendance dispute on the same date."
        why="Use this as evidence if you need to dispute a marked-absent record."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{
          label: "Dispute",
          href: "/student/attendance/dispute",
        }}
      />
      <StudentAttendanceLogs />
      <DrillDownNav
        links={[
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
