"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";

/**
 * Vice-Principal per-student record. Same shared StudentDetail surface as
 * HOD / Principal — the full academic + residential + movement + attendance
 * picture, including the infographic overview. The VP previously had no
 * per-student record page; this closes that navigation gap.
 */
export default function VicePrincipalStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const studentId = decodeURIComponent(id ?? "");
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/vice-principal" />
      <DrillDownNav
        links={[
          { href: "/vice-principal", label: "Today" },
          { href: "/vice-principal/academics/departments", label: "Academics" },
          { href: "/vice-principal/attendance-exceptions", label: "Attendance Exceptions" },
          { href: "/principal/people", label: "People" },
        ]}
      />
    </Suspense>
  );
}
