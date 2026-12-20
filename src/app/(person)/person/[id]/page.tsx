"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";
import { useResolvedParams } from "@/hooks/useResolvedParams";

export default function StandaloneStudentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const p = useResolvedParams(params);
  if (!p) return null;
  const studentId = decodeURIComponent(p.id);
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/" />
    </Suspense>
  );
}
