"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { StudentList } from "@/components/admin/StudentList";

/**
 * Vice-Principal student directory. Every row deep-links to the vice-principal's
 * own per-student record (/vice-principal/students/[id]) — the full academic +
 * residential + attendance + movement picture, including the infographic
 * overview. Closes the navigation gap: the VP previously had no per-student
 * record surface at all.
 */
function VicePrincipalStudentsDirectory() {
  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Vice Principal"
        purpose="Institutional student directory — open any student's full record."
        why="Every row opens the student's complete academic, residential, attendance and movement record (infographic overview)."
        contextLabel="Student Records"
        statusTone="info"
        statusPill="Directory"
        statusSummary="Click any student to open their full record."
        primaryAction={{ label: "People", href: "/principal/people" }}
        secondaryAction={{ label: "Attendance Exceptions", href: "/vice-principal/attendance-exceptions" }}
      />
      <StudentList detailHrefPrefix="/vice-principal/students/" />
    </div>
  );
}

export default function VicePrincipalStudentsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <VicePrincipalStudentsDirectory />
      <DrillDownNav
        links={[
          { href: "/vice-principal", label: "Today" },
          { href: "/vice-principal/academics/departments", label: "Academics" },
          { href: "/vice-principal/attendance-exceptions", label: "Attendance Exceptions" },
          { href: "/principal/people", label: "People" },
        ]}
      />
    </Suspense>
  );
}
