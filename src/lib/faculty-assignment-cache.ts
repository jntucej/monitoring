"use client";
import { invalidateApiCache } from "@/hooks/useApiResource";

/**
 * Invalidate the browser-side API cache for every faculty resource that
 * depends on faculty_assignments (audit D-011, 2026-12-29).
 *
 * Call this — on the SAME device that made the mutation — after a SUCCESSFUL,
 * COMMITTED faculty-assignment write (POST /api/faculty-assignments or
 * DELETE /api/faculty-assignments/[id]). Do NOT call it on a failed mutation:
 * nothing changed, so nothing must be revalidated.
 *
 * Affected consumers (traced 2026-12-29, all use useApiResource /
 * cachedFetch, which is keyed by user + URL):
 *
 *   /api/faculty/my-classes        — useMyClassesFocus (faculty shell focus
 *                                    switcher; drives attendance/marks/schedule)
 *   /api/faculty/my-class          — per-class roster (attendance/take,
 *                                    attendance/live, periods/[periodNo],
 *                                    marks pages)
 *   /api/faculty/state            — dashboard + period page (reads
 *                                    faculty_assignments + class_periods)
 *   /api/faculty/attendance/roster — command-center + roster pages
 *
 * The admin assignment console reloads its own table via a direct fetch on
 * success (load()); the global clearCacheForUser is not used here because it
 * would blow away unrelated cached resources on the operator's device.
 */
export const FACULTY_ASSIGNMENT_AFFECTED_PREFIXES: readonly string[] = [
  "/api/faculty/my-classes",
  "/api/faculty/my-class",
  "/api/faculty/state",
  "/api/faculty/attendance/roster",
];

export function invalidateFacultyAssignmentCaches(): void {
  invalidateApiCache([...FACULTY_ASSIGNMENT_AFFECTED_PREFIXES]);
}
