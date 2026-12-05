"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ClassAttendanceOverview } from "@/components/hod/ClassAttendanceOverview";

export default function HodClassAttendancePage({
  params,
}: {
  params: { id: string };
}) {
  const classId = decodeURIComponent(params.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <ClassAttendanceOverview classId={classId} />
    </Suspense>
  );
}
