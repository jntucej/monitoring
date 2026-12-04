"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";

export default function StandaloneStudentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const studentId = decodeURIComponent(params.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/" />
    </Suspense>
  );
}
