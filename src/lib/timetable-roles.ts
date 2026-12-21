import type { Role } from "@/lib/types";

/**
 * Timetable Studio — role access matrix.
 *
 * Single source of truth for which roles can manage vs. view the
 * Zero-Hardcoded Class Timetable & Workload Studio. The studio is
 * HOD-owned but visible across the academic hierarchy + faculty +
 * student (read-only views) + admin/sysadmin.
 */

/** Roles that may manage (create / allocate / upsert entries / publish). */
export const TIMETABLE_MANAGE_ROLES: Role[] = [
  "admin",
  "sysadmin",
  "principal",
  "vice_principal",
  "hod",
  "oie",
  "exam_branch",
  "timetable_committee",
];

/** Read-only roles that may open the studio but not mutate it. */
export const TIMETABLE_VIEW_ROLES: Role[] = [
  ...TIMETABLE_MANAGE_ROLES,
  "faculty",
  "student",
];

/**
 * Privileged roles that see/manage the studio tenant-wide (all departments),
 * instead of being scoped to their own department.
 */
export const TIMETABLE_PRIVILEGED_ROLES: Role[] = [
  "admin",
  "sysadmin",
  "principal",
];

export function isTimetablePrivileged(
  role: string | null | undefined,
): boolean {
  return (
    !!role && (TIMETABLE_PRIVILEGED_ROLES as readonly string[]).includes(role)
  );
}

export function canManageTimetable(role: string | null | undefined): boolean {
  return !!role && (TIMETABLE_MANAGE_ROLES as readonly string[]).includes(role);
}

export function canViewTimetable(role: string | null | undefined): boolean {
  return !!role && (TIMETABLE_VIEW_ROLES as readonly string[]).includes(role);
}

/**
 * Single-tenant CEJ institution id. The timetable schema is tenant-keyed;
 * the live deployment is JNTUH CEJ. Overridable via TENANT_ID for multi-tenant.
 */
export const TIMETABLE_TENANT_ID = process.env.TENANT_ID ?? "JNTUHCEJ";
