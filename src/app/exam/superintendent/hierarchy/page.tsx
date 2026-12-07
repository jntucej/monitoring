"use client";

import { ScopedHierarchyPage } from "@/components/dashboard/ScopedHierarchyPage";

export default function ExamSuperintendentHierarchyPage() {
  return (
    <ScopedHierarchyPage
      allowedRoles={["exam_superintendent", "exam_branch", "oie", "principal", "admin", "sysadmin"]}
      roleLabel="Exam Superintendent"
      homeHref="/exam/superintendent"
      area="exam"
    />
  );
}
