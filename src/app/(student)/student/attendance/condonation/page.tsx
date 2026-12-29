"use client";

/**
 * /student/attendance/condonation — apply for condonation when hall ticket is locked.
 * Consumes GET/POST /api/student/attendance/condonation.
 */
import { CondonationComposer } from "@/components/student/CondonationComposer";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function AttendanceCondonationPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Condonation</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Submit a condonation application to unlock your hall ticket when attendance is in the condonation band"
        contextLabel="Condonation Application"
        statusSummary="Grounds category, absence dates, missed hours, supporting fee status, and the current active condonation record."
        why="Condonation is only available when your aggregate is in the condonation band and your hall ticket is locked."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{
          label: "Threshold",
          href: "/student/attendance/threshold",
        }}
      />
      <CondonationComposer />
      <DrillDownNav
        links={[
          { href: "/student/attendance/threshold", label: "Threshold" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
