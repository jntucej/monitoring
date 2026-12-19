// src/config/roles/visitor.ts
// Visitor — sky · playful

import type { RoleConfig } from "./types";

export const VISITOR_CONFIG: RoleConfig = {
  id: "visitor",
  label: "Visitor",
  identity: {
    accent: "sky",
    accentMuted: "sky-muted",
    surfaceTint: "#f0f9ff",
    radius: "md",
    motionPreset: "playful",
  },
  vocabulary: {
    host: "your host",
    visit: "your visit",
    gate: "the gate",
    qr: "your QR",
    countdown: "until you arrive",
  },
  home: [
    { widget: "VisitCountdown", size: "lg" },
    { widget: "HostInfo", size: "md" },
  ],
  signature: "VisitCountdown",
  emptyCopy: {
    no_visit: "No visit scheduled — use your QR code at the gate.",
  },
  loadingCopy: {
    dashboard: "Checking your visit…",
  },
  botPersona: {
    subtitle: "Your visit",
    chips: ["My QR", "My host", "Gate info",],
    questions: ["When does my visit end?", "Who is my host?", "Which gate should I use?",],
  },
  onboarding: {
    steps: [
      { target: "visit-countdown", title: "Your visit", body: "Countdown to end time, host name, and gate number — all in one card." },
    ],
  },
  greetingTemplate: "Hi {firstName} — your host is {hostName}, gate {locationName}, ends at {endTime}",
  capabilities: [
    { id: "visitor.pass.view", label: "View my pass / QR", kind: "ux", when: () => true },
    { id: "visitor.visit.countdown", label: "View visit countdown", kind: "ux", when: () => true },
    { id: "visitor.host.view", label: "View my host & gate info", kind: "ux", when: () => true },
    { id: "visitor.campus.wayfinding.view", label: "View static campus wayfinding", kind: "ux", when: () => true },
    { id: "visitor.check-in", label: "Check in at gate", kind: "security", when: () => true },
  ],
};
