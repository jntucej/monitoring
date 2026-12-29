"use client";

/**
 * /student/scholarships — scholarship awards and applications.
 * Restored (was removed 2026-12). Consumes GET /api/student/scholarships.
 */
import { StudentScholarshipsPage } from "@/components/student/StudentScholarshipsPage";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function ScholarshipsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Scholarships</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your scholarship awards, amounts, and application status"
        contextLabel="Scholarships & Aid"
        statusSummary="Approved and pending scholarship awards tracked by scheme and academic year."
        why="Awarded amounts reduce your net fee due; pending applications need follow-up documents."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{ label: "Fees", href: "/student/fees" }}
      />
      <StudentScholarshipsPage />
      <DrillDownNav
        links={[
          { href: "/student/dashboard", label: "Home" },
          { href: "/student/fees", label: "Fees" },
        ]}
      />
    </div>
  );
}
