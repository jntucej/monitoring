// src/config/roles/addl_controller_academic.ts
// Additional Controller (Academic) — inherits Exam Branch presentation;
// academic-examination specialization.
//
// Reuses exam-branch dashboard components and /exam-branch route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import type { RoleConfig } from "./types";

export const ADDL_CONTROLLER_ACADEMIC_CONFIG: RoleConfig = {
  id: "addl_controller_academic",
  label: "Addl. Controller (Academic)",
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
    schedules: "examination schedules",
    courses: "course coordination",
  },
  home: [
    { widget: "ExamCalendar", size: "lg" },
    { widget: "DiscrepancyRadar", size: "md" },
  ],
  signature: "ExamCalendar",
  emptyCopy: {
    no_discrepancies: "No discrepancies — results are clean.",
    no_sessions: "No sessions scheduled.",
  },
  loadingCopy: {
    dashboard: "Loading exam calendar…",
  },
  botPersona: {
    subtitle: "Academic Schedules · Coordination · Records",
    chips: [
      "Exam calendar",
      "Course coordination",
      "Academic records",
      "Discrepancies",
    ],
    questions: [
      "Which sessions have discrepancies?",
      "Show the current examination schedule",
      "What's the course coordination status?",
    ],
  },
  onboarding: {
    steps: [
      {
        target: "exam-calendar",
        title: "Exam calendar",
        body: "Scheduled sessions and course coordination at a glance.",
      },
    ],
  },
  greetingTemplate:
    "{sessionCount} sessions — {discrepancyCount} flagged, {oieCount} pending OIE handoff",
  profileSections: [
    { key: "professional", title: "Academic examination assignment", fields: ["designation", "official_email"] },
    { key: "relationships", title: "Academic reporting", fields: ["reports_to", "coordinates_with"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone"] },
  ],
};
