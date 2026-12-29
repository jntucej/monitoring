// src/lib/faculty-nav.ts
//
// The faculty route registry. The live catalog (`faculty_nav_items`) is the
// source of truth for order and labels when it is available. The registry
// itself now lives in the role config (`src/config/roles/faculty.ts` —
// `FACULTY_CONFIG.routes`), so the config IS the single source of truth and
// adding a faculty page is a config edit. This module stays as the import
// point for the shell and does two jobs:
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
import { getRoleRoutes } from "@/config/roles";

/** The faculty route registry (fallback + forward-fill source). */
export const FACULTY_NAV_REGISTRY: FacultyGKNav[] = getRoleRoutes("faculty") as FacultyGKNav[];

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