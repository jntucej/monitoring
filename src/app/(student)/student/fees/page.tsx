"use client";

import { Suspense, lazy } from "react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

const StudentFeesPage = lazy(() => import("@/components/student/StudentFeesPage"));

export default function FeesPage() {
  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="Student"
          purpose="Review tuition fees, hostel dues, scholarship adjustments, and payment receipts"
          contextLabel="Fees & Financial Dues"
          statusSummary="Track fee payment installments, outstanding college balances, and transaction receipts."
          why="Clearing semester dues before deadlines ensures uninterrupted exam hall ticket issuance and registration."
          primaryAction={{ label: "Scholarships", href: "/student/scholarships" }}
          secondaryActions={[
            { label: "Mess Bill", href: "/student/mess-bill" },
            { label: "Report Fee Issue", href: "/student/complaints/new" },
          ]}
        />
        <Suspense fallback={null}>
          <StudentFeesPage />
        </Suspense>
        <DrillDownNav
          links={[
            { href: "/student/scholarships", label: "Scholarships", desc: "Awards and aid" },
            { href: "/student/mess-bill", label: "Mess bill", desc: "Monthly mess charges" },
            { href: "/student/complaints/new", label: "Report fee issue", desc: "Raise a dispute" },
            { href: "/student/dashboard", label: "Home", desc: "Back to dashboard" },
          ]}
        />
      </div>
    </SakugaPageShell>
  );
}
