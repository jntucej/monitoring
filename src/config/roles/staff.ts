// src/config/roles/staff.ts
// Staff — slate · composed

import type { RoleConfig } from "./types";

export const STAFF_CONFIG: RoleConfig = {
  id: "staff",
  label: "Staff",
  identity: {
    accent: "slate",
    accentMuted: "slate-muted",
    surfaceTint: "#f8fafc",
    radius: "sm",
    motionPreset: "composed",
  },
  vocabulary: {
    duties: "your duties",
    requests: "your requests",
    roster: "duty roster",
    shifts: "shifts",
  },
  home: [
    { widget: "MyDay", size: "lg" },
    { widget: "DutyRoster", size: "md" },
  ],
  signature: "DutyRoster",
  emptyCopy: {
    no_duties: "No duties assigned today.",
  },
  loadingCopy: {
    dashboard: "Loading your duties…",
  },
  botPersona: {
    subtitle: "Duties · Roster · Requests",
    chips: ["My duties", "Duty roster", "Requests",],
    questions: ["What's my duty today?", "When is my next shift?", "How do I log a request?",],
  },
  onboarding: {
    steps: [
      { target: "duty-roster", title: "Duty roster", body: "Your assigned duties and upcoming shifts — quiet and clear." },
    ],
  },
  greetingTemplate: "Good {greeting}, {firstName} — {dutyCount} duties today, next shift at {shiftTime}",
  capabilities: [
    { id: "staff.duties.view", label: "View my duty roster", kind: "ux", when: () => true },
    { id: "staff.duties.log", label: "Log duty completion", kind: "security", when: () => true },
    { id: "staff.shift.view", label: "View shift schedule", kind: "ux", when: () => true },
    { id: "staff.request.submit", label: "Submit leave/maintenance request", kind: "security", when: () => true },
    { id: "staff.request.view", label: "View my request status", kind: "ux", when: () => true },
    { id: "staff.mess.view", label: "View mess status", kind: "ux", when: () => true },
    { id: "staff.incident.view", label: "View open incidents", kind: "ux", when: () => true },
  ],
};
