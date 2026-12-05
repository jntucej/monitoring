"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, use } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { ConfigureTimetable } from "@/components/hod/ConfigureTimetable";

export default function HodClassTimetablePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const classId = decodeURIComponent(id);
  return (
    <Suspense fallback={<PageLoading />}>
      <div className="space-y-4 min-w-0">
        <ContextSituationBar
          roleLabel="Head of Department"
          purpose="Configure the weekly timetable for this class: assign subjects, faculty, and time slots."
          why="A well-configured timetable ensures no two classes overlap and attendance is tracked per period."
          contextLabel="Configure Timetable"
          statusTone="info"
          statusSummary="Set up periods, subjects, and faculty for this class."
          primaryAction={{ label: "Classes", href: "/hod/classes" }}
          secondaryActions={[{ label: "Schedule", href: "/hod/schedule" }]}
        />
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
