"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";

/**
 * Principal per-student record. Reuses the shared, role-agnostic
 * StudentDetail surface (HOD, Principal, Vice-Principal all see the same
 * full academic + residential + movement + attendance picture for a student,
 * now including the infographic overview).
 *
 * Next 16: the route `params` prop is a Promise — use the synchronous
 * useParams() hook instead so the id is a real string when fetched.
 */
export default function PrincipalStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const studentId = decodeURIComponent(id ?? "");
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/principal/people" />
      <DrillDownNav
        links={[
          { href: "/principal", label: "Approvals" },
          { href: "/principal/home", label: "Today" },
          { href: "/principal/people", label: "People" },
          { href: "/principal/people/attendance", label: "Attendance" },
          { href: "/principal/operations", label: "Operations" },
        ]}
      />
    </Suspense>
  );
}
