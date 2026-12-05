// src/lib/faculty-nav.ts
//
// The faculty route registry. The live catalog (`faculty_nav_items`) is the
// source of truth for order and labels when it is available. This registry
// exists for two jobs:
//
//   1. Resilience — when the catalog query fails or returns nothing, the
//      registry is the fallback so the shell never renders an empty nav.
//   2. Forward-filling — pages that ship in code but have not been seeded yet
//      are appended after the catalog, keyed by the `key` so a seed row can
//      later take over without creating a duplicate.
//
// The four academic workflows (mentees, bridge, evaluations, internal exams)
// are consolidated under a single "Academics" item (/faculty/academics) to
// keep the rail lean; the legacy routes still exist and redirect into it.

import type { FacultyGKNav } from "./faculty-gatekeeper-types";

export const FACULTY_NAV_REGISTRY: FacultyGKNav[] = [
  { key: "overview", label: "Workbench", icon: "gauge", href: "/faculty" },
  { key: "attendance", label: "Attendance", icon: "clipboard", href: "/faculty/attendance" },
  { key: "attendance-take", label: "Take Attendance", icon: "list", href: "/faculty/attendance/take" },
  { key: "marks", label: "CIE Marks", icon: "list", href: "/faculty/marks" },
  { key: "assignments", label: "Assignments", icon: "clipboard", href: "/faculty/assignments" },
  { key: "materials", label: "Materials", icon: "book", href: "/faculty/materials" },
  { key: "academics", label: "Academics", icon: "users", href: "/faculty/academics" },
  { key: "schedule", label: "Schedule", icon: "calendar", href: "/faculty/schedule" },
  { key: "profile", label: "Profile", icon: "user", href: "/faculty/profile" },
];

/**
 * Merge the catalog nav with the code registry.
 *
 * Catalog rows win on order and labels. Any registry route the catalog does
 * not list — matched by `key`, falling back to `href` for seed rows that
 * predate the key — is appended. When the catalog is empty, the full
 * registry is returned.
 */
export function mergeFacultyNav(catalogNav: FacultyGKNav[] | null | undefined): FacultyGKNav[] {
  if (!catalogNav || catalogNav.length === 0) return FACULTY_NAV_REGISTRY;
  const seen = new Set(
    catalogNav.flatMap((item) => [item.key, item.href]),
  );
  const extra = FACULTY_NAV_REGISTRY.filter(
    (item) => !seen.has(item.key) && !seen.has(item.href),
  );
  return extra.length === 0 ? catalogNav : [...catalogNav, ...extra];
}