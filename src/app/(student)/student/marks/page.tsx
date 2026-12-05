"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, lazy } from "react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const StudentMarksPage = lazy(() => import("@/components/student/StudentMarksPage"));

export default function MarksPage() {
  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="Student"
          purpose="View internal marks, semester grade cards, credits earned, and GPA performance"
          contextLabel="Grades & Academic Marks"
          statusSummary="Track your subject-wise continuous evaluation, internal marks, and semester GPA."
          why="Regularly reviewing internal assessment marks helps identify subjects needing re-evaluation or attendance improvements before finals."
          primaryAction={{ label: "Exams Schedule", href: "/student/exams" }}
          secondaryActions={[
            { label: "Assignments", href: "/student/assignments" },
            { label: "Raise Class Request", href: "/student/class-requests" },
          ]}
        />
        <Suspense fallback={null}>
          <StudentMarksPage />
        </Suspense>
      <DrillDownNav links={ [
  { href: "/student/academics", label: "Academics" },
  { href: "/student/attendance", label: "Attendance" },
  { href: "/student/marks", label: "Marks" },
  { href: "/student/exams", label: "Exams" },
  { href: "/student/session-overview", label: "Sessions" },
  { href: "/student/attendance/dispute", label: "Dispute" },
] } />
      </div>
    </SakugaPageShell>
  );
}
