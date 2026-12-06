// src/config/roles/controller_examinations.ts
// Controller of Examinations — inherits OIE presentation;
// examination-authority scope, distinct from OIE operational staff.
//
// Reuses OIE dashboard components and /oie route.
// Permission grants are enforced separately by withAuthorization();
// this config controls presentation only — not an authorization grant.

import type { RoleConfig } from "./types";

export const CONTROLLER_EXAMINATIONS_CONFIG: RoleConfig = {
  id: "controller_examinations",
  label: "Controller of Examinations",
  identity: {
    accent: "orange",
    accentMuted: "orange-muted",
    surfaceTint: "#fff7ed",
    radius: "sm",
    motionPreset: "composed",
  },
  vocabulary: {
    candidates: "candidates",
    queue: "decision queue",
    history: "decision history",
    records: "exam records",
  },
  home: [
    { widget: "DecisionQueue", size: "lg" },
    { widget: "DecisionHistory", size: "md" },
  ],
  signature: "DecisionQueue",
  emptyCopy: {
    no_queue: "Decision queue is clear.",
  },
  loadingCopy: {
    dashboard: "Loading decision queue…",
  },
  botPersona: {
    subtitle: "Examination Authority · Decisions · Records",
    chips: [
      "Pending decisions",
      "Decision history",
      "Exam records",
      "Escalated items",
    ],
    questions: [
      "How many examination decisions are pending?",
      "What was the last controller decision?",
      "Show the escalated decision history",
    ],
  },
  onboarding: {
    steps: [
      {
        target: "decision-queue",
        title: "Decision queue",
        body: "Pending and escalated examination decisions — one screen, sorted by priority.",
      },
    ],
  },
  greetingTemplate:
    "{pendingCount} pending decisions — {escalatedCount} escalated, last decision: {lastDecision}",
  profileSections: [
    { key: "professional", title: "Examination authority", fields: ["designation", "official_email"] },
    { key: "positions", title: "Examination positions", fields: ["display_title", "effective_from", "effective_to"] },
    { key: "relationships", title: "Examination relationships", fields: ["reports_to", "supervises", "escalates_to"] },
    { key: "contact", title: "Official contact", fields: ["official_email", "official_phone", "office_location"] },
  ],
};
