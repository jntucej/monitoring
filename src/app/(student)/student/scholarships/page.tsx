"use client";

/**
 * /student/scholarships — aid schemes, eligibility, and application status.
 * Restored (was removed 2026-12). Consumes GET/POST /api/student/scholarships.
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
        purpose="View available scholarship schemes, eligibility, and application status"
        contextLabel="Scholarships & Aid"
        statusSummary="Schemes you match are highlighted; applications track from submission through disbursal."
        why="Many schemes are need- or merit-coded and auto-assess from your academic record."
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
