// src/config/roles/guardian.ts
// Guardian — calm-blue · calm

import type { RoleConfig } from "./types";

export const GUARDIAN_CONFIG: RoleConfig = {
  id: "guardian",
  label: "Guardian",
  identity: {
    accent: "calm-blue",
    accentMuted: "calm-blue-muted",
    surfaceTint: "#eff6ff",
    radius: "sm",
    motionPreset: "calm",
  },
  vocabulary: {
    student: "your child",
    passes: "check-ins",
    mess: "meal status",
    attendance: "present/absent",
    achievements: "progress",
  },
  home: [
    { widget: "ChildStatusCard", size: "lg" },
    { widget: "LastSeenCard", size: "md" },
  ],
  signature: "LastSeenCard",
  emptyCopy: {
    no_child: "No child linked to this account yet.",
  },
  loadingCopy: {
    dashboard: "Fetching your child's status…",
  },
  botPersona: {
    subtitle: "Your child at a glance",
    chips: ["Check-in", "Attendance", "Mess", "Contact",],
    questions: ["When was my child last seen?", "What's my child's attendance this week?", "How do I schedule a visit?",],
  },
  onboarding: {
    steps: [
      { target: "main-content", title: "Your child, in real time", body: "Last-seen status, attendance, and mess balance — always current." },
    ],
  },
  greetingTemplate: "Good {greeting}, {firstName} — {childName} last seen at {gate} {timeAgo}",
  capabilities: [
    { id: "guardian.child.status.view", label: "View child's last-seen status", kind: "ux", when: () => true },
    { id: "guardian.child.movement.view", label: "View child's gate movement", kind: "ux", when: () => true },
    { id: "guardian.child.attendance.view", label: "View child's attendance", kind: "ux", when: () => true },
    { id: "guardian.child.mess.view", label: "View child's mess balance", kind: "ux", when: () => true },
    { id: "guardian.pass.request", label: "Request outing/home pass", kind: "security", when: () => true },
    { id: "guardian.pass.status.view", label: "View pass clearance status", kind: "ux", when: () => true },
    { id: "guardian.visit.schedule", label: "Schedule a visit", kind: "security", when: () => true },
    { id: "guardian.alerts.view", label: "View curfew/emergency alerts", kind: "ux", when: () => true },
    { id: "guardian.contact.otp", label: "Receive OTP/telephonic clearance", kind: "security", when: () => true },
  ],
};
