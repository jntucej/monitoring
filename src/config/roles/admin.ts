// src/config/roles/admin.ts
// Admin — charcoal · composed

import type { RoleConfig } from "./types";

export const ADMIN_CONFIG: RoleConfig = {
  id: "admin",
  label: "Admin",
  identity: {
    accent: "charcoal",
    accentMuted: "charcoal-muted",
    surfaceTint: "#f8fafc",
    radius: "sm",
    motionPreset: "composed",
  },
  vocabulary: {
    students: "people",
    gates: "gates",
    services: "services",
    health: "system health",
    users: "accounts",
  },
  home: [
    { widget: "CampusStatusBar", size: "lg" },
    { widget: "GateHealth", size: "md" },
    { widget: "UserStats", size: "md" },
  ],
  signature: "CampusStatusBar",
  emptyCopy: {
    no_gates: "No gates registered.",
  },
  loadingCopy: {
    dashboard: "Assembling campus status…",
  },
  botPersona: {
    subtitle: "Campus · People · Gates",
    chips: ["Campus status", "Gate health", "User stats",],
    questions: ["What's the overall campus health?", "Which gates are degraded?", "How many users are active today?",],
  },
  onboarding: {
    steps: [
      { target: "campus-status", title: "Campus digital twin", body: "One strip: gate status, service health, user counts, active incidents." },
    ],
  },
  greetingTemplate: "Campus — {gateCount} gates, {serviceCount} services, {userCount} active users",
  capabilities: [
    { id: "campus.view", label: "View campus overview", kind: "ux", when: () => true },
    { id: "gates.view", label: "View gate status", kind: "ux", when: () => true },
    { id: "gates.manage", label: "Manage gates & devices", kind: "security", when: () => true },
    { id: "users.manage", label: "Manage users & roles", kind: "security", when: () => true },
    { id: "classes.manage", label: "Manage classes & cohorts", kind: "security", when: () => true },
    { id: "attendance.view", label: "View campus attendance", kind: "ux", when: () => true },
    { id: "attendance.amend", label: "Amend locked attendance", kind: "security", when: () => true },
    { id: "complaints.view", label: "View complaint queue", kind: "ux", when: () => true },
    { id: "complaints.route", label: "Route complaints to owners", kind: "security", when: () => true },
    { id: "audit.view", label: "View audit logs", kind: "security", when: () => true },
    { id: "policy.view", label: "View active policies", kind: "ux", when: () => true },
    { id: "policy.draft", label: "Draft policy changes", kind: "security", when: () => true },
  ],
};
