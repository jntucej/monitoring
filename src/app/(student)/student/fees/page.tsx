"use client";

/**
 * /student/fees — fee ledger, dues, and payment reference logging.
 * Restored (was removed 2026-12). Consumes GET/POST /api/student/fees.
 */
import { StudentFeesPage } from "@/components/student/StudentFeesPage";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function FeesPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Fees</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your fee items, outstanding dues, and log a payment reference"
        contextLabel="Fee Ledger & Dues"
        statusSummary="Tuition, hostel, and exam fees post here once raised by the Accounts Office."
        why="Keeping dues clear keeps your hall ticket eligible and avoids holds on results."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{
          label: "Scholarships",
          href: "/student/scholarships",
        }}
      />
      <StudentFeesPage />
      <DrillDownNav
        links={[
          { href: "/student/dashboard", label: "Home" },
          { href: "/student/scholarships", label: "Scholarships" },
        ]}
      />
    </div>
  );
}
