// src/config/roles/dean.ts
// Dean — inherits HOD academic-leadership presentation;
// institutional-scope academic oversight, not sysadmin.
//
// Reuses HOD academic components at institutional scope.
// Routes to /dean (NOT /sysadmin/academic-status).
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import type { RoleConfig } from "./types";

export const DEAN_CONFIG: RoleConfig = {
  id: "dean",
  label: "Dean (Academic)",
  identity: {
    accent: "indigo",
    accentMuted: "indigo-muted",
    surfaceTint: "#eef2ff",
    radius: "sm",
    motionPreset: "calm",
  },
  vocabulary: {
    faculty: "faculty across schools",
    department: "academic portfolio",
    approvals: "institutional approvals",
    students: "student body",
  },
  home: [
    { widget: "MorningBrief", size: "lg" },
    { widget: "DepartmentPulse", size: "md" },
    { widget: "ApprovalsInbox", size: "md" },
    { widget: "InstitutionalAcademicReport", size: "md" },
  ],
  signature: "InstitutionalAcademicReport",
  capabilities: [
    { id: "academic.overview.view", label: "View institutional academic overview", kind: "ux", when: () => true },
    { id: "academic.approvals.view", label: "View institutional approvals", kind: "ux", when: () => true },
  ],
  emptyCopy: {
    no_approvals: "No pending institutional approvals.",
  },
  loadingCopy: {
    dashboard: "Pulling institutional academic status…",
    approvals: "Loading institutional inbox…",
  },
  botPersona: {
    subtitle: "Institutional · Departments · Approvals",
    chips: [
      "Academic portfolio",
      "Department summaries",
      "Institutional approvals",
      "Academic status",
    ],
    questions: [
      "What's the current academic status across departments?",
      "Show the institutional approval queue",
      "Which departments need attention this term?",
    ],
  },
  onboarding: {
    steps: [
      {
        target: "main-content",
        title: "Institutional academic overview",
        body: "Faculty portfolio, department summaries and academic status at institutional scope.",
      },
    ],
  },
  greetingTemplate:
    "{deptCount} departments in portfolio — {pendingApprovals} approvals pending, {alertCount} academic alerts",
};
