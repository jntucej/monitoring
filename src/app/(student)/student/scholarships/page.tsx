"use client";

import { Suspense, lazy } from "react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

const StudentScholarshipsPage = lazy(() => import("@/components/student/StudentScholarshipsPage"));

export default function ScholarshipsPage() {
  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="Student"
          purpose="Track merit scholarships, welfare endowments, grant disbursements, and eligibility criteria"
          contextLabel="Scholarships & Financial Aid"
          statusSummary="Explore eligible scholarship programs, application statuses, and disbursement records."
          why="Scholarship disbursements automatically apply toward pending semester tuition balances or designated bank accounts."
          primaryAction={{ label: "College Fees", href: "/student/fees" }}
          secondaryActions={[
            { label: "Report Aid Issue", href: "/student/complaints/new" },
            { label: "Student Home", href: "/student" },
          ]}
        />
        <Suspense fallback={null}>
          <StudentScholarshipsPage />
        </Suspense>
        <DrillDownNav
          links={[
            { href: "/student/fees", label: "Fees & dues", desc: "Balances and receipts" },
            { href: "/student/complaints/new", label: "Report aid issue", desc: "Raise a dispute" },
            { href: "/student/achievements", label: "Achievements", desc: "Merit records" },
            { href: "/student/dashboard", label: "Home", desc: "Back to dashboard" },
          ]}
        />
      </div>
    </SakugaPageShell>
  );
}
