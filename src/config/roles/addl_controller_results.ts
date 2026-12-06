// src/config/roles/addl_controller_results.ts
// Additional Controller (Results) — inherits Exam Branch presentation;
// results-processing specialization.
//
// Reuses exam-branch dashboard components and /exam-branch route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import type { RoleConfig } from "./types";

export const ADDL_CONTROLLER_RESULTS_CONFIG: RoleConfig = {
  id: "addl_controller_results",
  label: "Addl. Controller (Results)",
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
    results: "results processing",
    corrections: "correction tracking",
    publications: "result publications",
  },
  home: [
    { widget: "ExamCalendar", size: "lg" },
    { widget: "DiscrepancyRadar", size: "md" },
  ],
  signature: "DiscrepancyRadar",
  emptyCopy: {
    no_discrepancies: "No discrepancies — results are clean.",
    no_results: "No results pending processing.",
  },
  loadingCopy: {
    dashboard: "Loading results processing queue…",
  },
  botPersona: {
    subtitle: "Results · Corrections · Publications",
    chips: [
      "Results processing",
      "Correction tracking",
      "Result publications",
      "Discrepancies",
    ],
    questions: [
      "How many results are pending publication?",
      "Show the correction and verification queue",
      "What's the results processing status?",
    ],
  },
  onboarding: {
    steps: [
      {
        target: "discrepancy-radar",
        title: "Discrepancy radar",
        body: "Results pending processing, correction and verification tracking.",
      },
    ],
  },
  greetingTemplate:
    "{resultCount} results in processing — {correctionCount} corrections, {publicationCount} publications pending",
  profileSections: [
    { key: "professional", title: "Results specialization", fields: ["designation", "official_email"] },
    { key: "relationships", title: "Results reporting", fields: ["reports_to", "escalates_to"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone"] },
  ],
};
