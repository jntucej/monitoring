"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";

/**
 * HOD student detail. Reuses the shared, role-agnostic StudentDetail surface
 * (the same one used at /person/[id]) so the HOD sees the full academic,
 * residential and movement picture for a single student.
 */
export default function HodStudentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const studentId = decodeURIComponent(params.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/hod/students" />
    </Suspense>
  );
}
