"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ClassTeacherAssigner } from "@/components/hod/ClassTeacherAssigner";
import { ConfigureTimetable } from "@/components/hod/ConfigureTimetable";
import { useResolvedParams } from "@/hooks/useResolvedParams";

export default function HodClassTeacherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const classId = decodeURIComponent(p.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Manage class teacher, class details, and weekly timetable for this class."
          why="Every class must have a class teacher, configured periods, and a clear weekly schedule."
          contextLabel="Class Management"
          statusTone="info"
          statusSummary="Assign teacher, edit class details, configure timetable."
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        <ClassTeacherAssigner classId={classId} />
        <ConfigureTimetable classId={classId} />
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
