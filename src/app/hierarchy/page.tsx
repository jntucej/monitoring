"use client";

// src/app/hierarchy/page.tsx
// /hierarchy — role-aware hub.
//
// The root page has no role shell of its own, and every role links here from
// its nav. Instead of showing a bare, chrome-less view (which broke the
// layout of every role that opened it), this page detects the signed-in
// role and redirects to that role's scoped hierarchy page — the one that is
// wrapped in AuthGuard + ContextSituationBar and uses the real
// SpatialPeopleMapWorkspace data path.
//
// Unknown/legacy roles fall back to the campus-wide (admin) hierarchy view.

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/authStore";

const ROLE_HIERARCHY: Record<string, string> = {
  principal: "/principal/hierarchy",
  vice_principal: "/vice-principal/hierarchy",
  hod: "/hod/hierarchy",
  deputy_warden: "/deputy-warden/hierarchy",
  hostel_manager: "/hostel-manager/hierarchy",
  oie: "/oie/hierarchy",
  operator: "/operator/hierarchy",
  caretaker: "/hostel-manager/hierarchy",
  supervisor: "/supervisor/hierarchy",
  student: "/student/mess/hierarchy",
  exam_branch: "/exam-branch/hierarchy",
  exam_superintendent: "/exam/superintendent/hierarchy",
  admin: "/admin/hierarchy",
  sysadmin: "/admin/hierarchy",
};

export default function HierarchyHub() {
  const router = useRouter();
  const role = useAuthStore((s) => s.role);

  useEffect(() => {
    const target = (role && ROLE_HIERARCHY[role]) || "/admin/hierarchy";
    router.replace(target);
  }, [role, router]);

  return (
    <div className="mx-auto max-w-3xl px-4 py-16 text-center">
      <p className="text-sm text-text-muted">Loading your hierarchy…</p>
    </div>
  );
}
