"use client";

/**
 * /oie/exam-ops — OIE Exam Ops, Hall Ticket Gate & Results.
 * KPI strip + 3-tab operations (Hall Ticket Gate / Registrations & RC-RV /
 * CIE Locks & Results). Catalog-driven, zero-hardcoded, live-DB.
 */
import { Suspense } from "react";
import { OieShell } from "@/components/oie/OieShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function OieExamOpsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OieShell view="exam-ops" />
    </Suspense>
  );
}
