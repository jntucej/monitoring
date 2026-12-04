"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { DepartmentSchedule } from "@/components/hod/DepartmentSchedule";

export default function HodSchedulePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <DepartmentSchedule />
    </Suspense>
  );
}
