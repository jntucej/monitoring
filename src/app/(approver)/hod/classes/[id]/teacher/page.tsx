"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ClassTeacherAssigner } from "@/components/hod/ClassTeacherAssigner";

export default function HodClassTeacherPage({
  params,
}: {
  params: { id: string };
}) {
  const classId = decodeURIComponent(params.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Assign a class teacher to this class."
          why="Every class must have a class teacher responsible for attendance, assessments, and communication."
          contextLabel="Class Teacher"
          statusTone="info"
          statusSummary="Assign one faculty member as class teacher."
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
        <ClassTeacherAssigner classId={classId} />
      </div>
    </Suspense>
  );
}
