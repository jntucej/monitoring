"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { HodExamReview } from "@/components/hod/HodExamReview";

export default function ExamReviewPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Review and approve/reject internal exam proposals for your department."
          why="HOD signs off on internal exam proposals before they are scheduled."
          contextLabel="Exam Review"
          statusTone="info"
          statusSummary="Approve or reject exam proposals."
          primaryAction={{ label: "Today Overview", href: "/hod/home" }}
          secondaryActions={[{ label: "Reports", href: "/hod/reports" }]}
        />
        <HodExamReview />
      </div>
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
