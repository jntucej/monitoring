"use client";

/**
 * /student/guardian — your verified guardian links (next-of-kin).
 * Consumes GET /api/student/guardian.
 */
import { StudentGuardianLinks } from "@/components/student/StudentGuardianLinks";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function GuardianPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Guardians</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your verified guardian links on file"
        contextLabel="Guardian Links"
        statusSummary="Guardians verified with the college can be contacted for emergencies and leave approvals."
        why="Only verified guardians are authorized to act on your behalf for hostel leave and gate passes."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentGuardianLinks />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
