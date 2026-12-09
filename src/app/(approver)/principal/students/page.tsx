"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { StudentList } from "@/components/admin/StudentList";

/**
 * Principal student directory. Every row deep-links to the principal's own
 * per-student record (/principal/students/[id]) — the full academic +
 * residential + movement + attendance picture, including the infographic
 * overview. Previously the principal's register funnelled students to
 * /admin/students/:id, an admin-only route they had no right to open.
 */
function PrincipalStudentsDirectory() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Principal"
        purpose="Institutional student directory — open any student's full record."
        why="Every row opens the student's complete academic, residential, attendance and movement record (infographic overview)."
        contextLabel="Student Records"
        statusTone="info"
        statusPill="Directory"
        statusSummary="Click any student to open their full record."
        primaryAction={{ label: "People", href: "/principal/people" }}
        secondaryAction={{ label: "Attendance", href: "/principal/people/attendance" }}
      />
      <StudentList detailHrefPrefix="/principal/students/" />
    </div>
  );
}

export default function PrincipalStudentsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PrincipalStudentsDirectory />
      <DrillDownNav
        links={[
          { href: "/principal", label: "Approvals" },
          { href: "/principal/home", label: "Today" },
          { href: "/principal/people", label: "People" },
          { href: "/principal/operations", label: "Operations" },
        ]}
      />
    </Suspense>
  );
}
