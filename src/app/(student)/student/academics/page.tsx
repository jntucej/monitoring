"use client";

import { Suspense, lazy } from "react";
import { SakugaPageShell } from "@/components/student/SakugaPageShell";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const AcademicCommandCentre = lazy(
  () => import("@/components/student/AcademicCommandCentre"),
);

/**
 * /student/academics — the Academic Command Centre.
 *
 * One screen that answers the questions a student actually asks:
 *   · Am I safe on attendance, and how many classes can I miss?
 *   · Which subjects are slipping, and are they trending up or down?
 *   · What is due, and what is overdue?
 *   · What do I still owe, and when is my next exam?
 *
 * Everything is computed from the student's own records through
 * /api/student/insights — no mock numbers, no cross-student data.
 */
export default function AcademicsStudentPage() {
  return (
    <SakugaPageShell>
      <div className="space-y-4">
        <ContextSituationBar
          roleLabel="Student"
          purpose="See attendance runway, subject risk, deadlines, dues and exam timing in one command centre"
          contextLabel="Academic Command Centre"
          statusSummary="Attendance cushion, subject-by-subject performance, and every pending deadline ranked by urgency."
          why="Acting on the highest-priority items first protects your hall-ticket eligibility and keeps semester arrears from accumulating."
          primaryAction={{ label: "Attendance Detail", href: "/student/attendance" }}
          secondaryActions={[
            { label: "Today's Classes", href: "/student/today-class" },
            { label: "Marks & Grades", href: "/student/marks" },
            { label: "Exam Schedule", href: "/student/exams" },
            { label: "Assignments", href: "/student/assignments" },
          ]}
        />
        <Suspense fallback={null}>
          <AcademicCommandCentre />
        </Suspense>
      </div>
    </SakugaPageShell>
  );
}
