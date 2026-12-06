// src/config/roles/addl_controller_automation.ts
// Additional Controller (Automation) — inherits Exam Branch presentation;
// examination-automation specialization.
//
// Reuses exam-branch dashboard components and /exam-branch route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import type { RoleConfig } from "./types";

export const ADDL_CONTROLLER_AUTOMATION_CONFIG: RoleConfig = {
  id: "addl_controller_automation",
  label: "Addl. Controller (Automation)",
  identity: {
    accent: "amber",
    accentMuted: "amber-muted",
    surfaceTint: "#fffbeb",
    radius: "sm",
    motionPreset: "swift",
  },
  vocabulary: {
    students: "candidates",
    sessions: "exam sessions",
    workflows: "automation workflows",
    jobs: "processing jobs",
    integrations: "integration status",
  },
  home: [
    { widget: "ExamCalendar", size: "lg" },
    { widget: "DiscrepancyRadar", size: "md" },
  ],
  signature: "ExamCalendar",
  emptyCopy: {
    no_jobs: "No automation jobs running.",
    no_discrepancies: "No discrepancies detected.",
  },
  loadingCopy: {
    dashboard: "Loading automation workflow status…",
  },
  botPersona: {
    subtitle: "Workflows · Job Status · Integration Reports",
    chips: [
      "Automation workflows",
      "Job status",
      "Processing reports",
      "Integration health",
    ],
    questions: [
      "Which automation jobs are currently running?",
      "Show workflow monitoring status",
      "What's the integration and processing health?",
    ],
  },
  onboarding: {
    steps: [
      {
        target: "exam-calendar",
        title: "Automation overview",
        body: "Workflow monitoring, job status and integration health at a glance.",
      },
    ],
  },
  greetingTemplate:
    "{jobCount} automation jobs active — {integrationCount} integrations healthy, {failureCount} failures to review",
  profileSections: [
    { key: "professional", title: "Automation specialization", fields: ["designation", "official_email"] },
    { key: "relationships", title: "Automation reporting", fields: ["reports_to", "coordinates_with"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone"] },
  ],
};
