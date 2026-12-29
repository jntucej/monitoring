"use client";

/**
 * /student/state — campus-wide state affecting students.
 * Consumes GET /api/student/state.
 */
import { StudentCampusStateCard } from "@/components/student/StudentCampusStateCard";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function StatePage() {
  return (
    <div className="mx-auto w-full max-w-lg px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Campus State</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View campus-wide status: mode, curfew, emergency, and active notices"
        contextLabel="Campus State"
        statusSummary="Campus mode, curfew active, emergency active, and any active notice with last updated timestamp."
        why="Campus state affects movement, curfew, and facility access across campus."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentCampusStateCard />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
