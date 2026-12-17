// src/config/roles/learner.ts
// Learner — read-only audience role for self-service onboarding/training.
// Viewer-only surface: no actions, no approvals, no write paths.
// Inherits visitor presentation baseline; overrides identity + capabilities.

import { VISITOR_CONFIG } from "./visitor";
import type { RoleConfig } from "./types";

export const LEARNER_CONFIG: RoleConfig = {
  ...VISITOR_CONFIG,
  id: "learner",
  label: "Learner (read-only)",
  identity: {
    accent: "slate",
    accentMuted: "slate-muted",
    surfaceTint: "#f8fafc",
    radius: "sm",
    motionPreset: "calm",
  },
  vocabulary: {
    courses: "your courses",
    modules: "learning modules",
    progress: "your progress",
    assessments: "knowledge checks",
  },
  home: [
    { widget: "LearningProgress", size: "lg" },
    { widget: "UpcomingAssessments", size: "md" },
  ],
  signature: "LearningProgress",
  emptyCopy: {
    no_courses: "No courses assigned yet.",
    no_assessments: "No knowledge checks available.",
  },
  loadingCopy: {
    dashboard: "Loading your learning dashboard…",
  },
  botPersona: {
    subtitle: "Courses · Progress · Assessments",
    chips: ["My courses", "Progress", "Assessments", "Resources"],
    questions: [
      "What courses am I enrolled in?",
      "What's my completion percentage?",
      "Are there any upcoming assessments?",
      "Show my learning resources.",
    ],
  },
  onboarding: {
    steps: [
      { target: "dashboard", title: "Learning Dashboard", body: "Your personal course overview with progress tracking and upcoming assessments." },
      { target: "courses", title: "Browse Courses", body: "Find and enroll in available courses. Filter by category or search by keyword." },
      { target: "assessments", title: "Knowledge Checks", body: "Complete assessments to verify your understanding and earn completion badges." },
    ],
  },
  greetingTemplate: "{courseCount} courses — {progress}% complete, {assessmentCount} pending assessments",
  capabilities: [
    { id: "learner.dashboard.view", label: "View learning dashboard", kind: "ux", when: () => true },
    { id: "learner.courses.view", label: "Browse and enroll in courses", kind: "ux", when: () => true },
    { id: "learner.progress.view", label: "View own progress", kind: "ux", when: () => true },
    { id: "learner.assessments.view", label: "View available assessments", kind: "ux", when: () => true },
    { id: "learner.assessments.take", label: "Take knowledge assessments", kind: "ux", when: () => true },
    { id: "learner.resources.view", label: "View learning resources", kind: "ux", when: () => true },
  ],
};
