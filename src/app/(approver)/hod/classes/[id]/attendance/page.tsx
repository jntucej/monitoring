"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ClassAttendanceOverview } from "@/components/hod/ClassAttendanceOverview";
import { useResolvedParams } from "@/hooks/useResolvedParams";

export default function HodClassAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const classId = decodeURIComponent(p.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <ClassAttendanceOverview classId={classId} />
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
