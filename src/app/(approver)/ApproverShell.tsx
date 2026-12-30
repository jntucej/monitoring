"use client";

import React from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { ProfileSwitcher } from "@/components/identity/ProfileSwitcher";
import { IntegrityInboxStrip } from "@/components/integrity";
import type { Role } from "@/lib/types";

const ALLOWED_APPROVER_ROLES: Role[] = [
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "principal",
  "vice_principal",
  "hod",
  "oie",
  "exam_branch",
  "faculty",
  "exam_superintendent",
  "hostel",
  "staff",
  "emo",
  "guardian",
  "parent",
  "admin",
  "sysadmin",
  // New committee / controller roles added alongside existing approver roles
  "chief_warden",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
  "council",
  "senate",
  "board_of_studies",
  "curricular_advisory",
  "iqac",
  "academic_audit",
  "anti_ragging_committee",
  "grievance_committee",
  "timetable_committee",
  "estate_committee",
];

export function ApproverShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={ALLOWED_APPROVER_ROLES}>
      <div className="min-h-screen bg-bg-canvas">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-bg-surface px-4 py-2">
          <span className="text-sm font-semibold text-text-secondary">Role context</span>
          <ProfileSwitcher />
        </header>
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          {/* Role-scoped Needs-Wiring inbox strip (self-hides for roles without
              an integrity inbox; roles like HOD / hostel_manager see it). */}
          <IntegrityInboxStrip compact />
          {children}
        </div>
      </div>
    </AuthGuard>
  );
}
