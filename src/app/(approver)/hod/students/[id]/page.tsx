"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { PageLoading } from "@/components/shared/LoadingStates";
import { StudentDetail } from "@/components/shared/StudentDetail";

/**
 * HOD student detail. Reuses the shared, role-agnostic StudentDetail surface
 * (the same one used at /person/[id]) so the HOD sees the full academic,
 * residential and movement picture for a single student.
 *
 * Next 16: the route `params` prop is a Promise — use the synchronous
 * useParams() hook so the id is a real string when fetched.
 */
export default function HodStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const studentId = decodeURIComponent(id ?? "");
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentDetail studentId={studentId} backHref="/hod/students" />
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
