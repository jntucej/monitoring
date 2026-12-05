"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { useAuthStore } from "@/stores/authStore";
import { CreateClassForm } from "@/components/hod/CreateClassForm";

export default function HodCreateClassPage() {
  const departmentId = useAuthStore((s) => s.user?.departmentId);
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Create a class in 3 steps: define it, assign students, configure its timetable."
          why="Each class gets its own weekly timetable. Step 1 creates the class, Step 2 filters students by year/section to assign, Step 3 opens the timetable configurator."
          contextLabel="Create Class (3-step wizard)"
          statusTone="info"
          statusSummary="Define → Assign students → Configure timetable"
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        {departmentId ? (
          <CreateClassForm departmentId={departmentId} />
        ) : (
          <div className="rounded-xl border border bg-surface p-6 text-sm text-text-muted">
            No department linked to this HOD account. Contact admin.
          </div>
        )}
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
