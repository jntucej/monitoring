/**
 * Central role registry. Single source of truth for role identifiers.
 * Adding a role = add its key here + add a DB migration to extend
 * public.users.role CHECK constraint + insert into public.config_roles_registry schema.
 */
export const ROLES = {
  OPERATOR:        "operator",
  ADMIN:           "admin",
  SYSADMIN:        "sysadmin",
  SUPERVISOR:      "supervisor",
  GUARDIAN:        "guardian",
  PARENT:          "parent",
  HOD:             "hod",
  STUDENT:         "student",
  // WARDEN removed 2026-11: its hostel-management responsibilities were
  // consolidated into PRINCIPAL. The "warden" string value is no longer a
  // valid Role; existing DB rows carrying it are reassigned by migration
  // 20261125000001. deputy_warden / hostel_manager are kept.
  FACULTY:         "faculty",
  STAFF:           "staff",
  WORKER:          "worker",
  VISITOR:         "visitor",
  LEARNER:         "learner",
  CARETAKER:       "caretaker",
  DEPUTY_WARDEN:   "deputy_warden",
  HOSTEL_MANAGER:  "hostel_manager",
  PRINCIPAL:       "principal",
  VICE_PRINCIPAL:  "vice_principal",
  OIE:             "oie",
  EXAM_BRANCH:     "exam_branch",
  EXAM_SUPERINTENDENT: "exam_superintendent",
  MESS_INCHARGE:   "mess_incharge",
  EMO:             "emo",
  // Entity-aligned roles (JNTUH CEJ org chart; see docs/JNTUH_CEJ_ROLE_HIERARCHY.md)
  DEAN:                "dean",
  CHIEF_WARDEN:        "chief_warden",
  CONTROLLER_EXAMS:    "controller_examinations",
  ADDL_CTRL_ACADEMIC:  "addl_controller_academic",
  ADDL_CTRL_RESULTS:   "addl_controller_results",
  ADDL_CTRL_AUTOMATION:"addl_controller_automation",
  // T0 statutory / advisory committees (migration 20271207000001).
  // Registered so they can be assigned + referenced in governance_matrix and
  // escalation ladders. No API route lists them yet, so this is additive —
  // no existing surface becomes more permissive. Per-API RBAC + ladder +
  // quorum wiring lands in a follow-up before they act on data.
  COUNCIL:             "council",
  SENATE:              "senate",
  BOARD_OF_STUDIES:    "board_of_studies",
  CURRICULAR_ADVISORY: "curricular_advisory",
  IQAC:                "iqac",
  ACADEMIC_AUDIT:      "academic_audit",
  ANTI_RAGGING:        "anti_ragging_committee",
  GRIEVANCE:           "grievance_committee",
  TIMETABLE:           "timetable_committee",
  ESTATE:              "estate_committee",
  // Legacy roles — folded but still recognized for approver surface compatibility
  HOSTEL:          "hostel",
} as const;

export type RoleKey = keyof typeof ROLES;
export type Role    = (typeof ROLES)[RoleKey];

/** Roles that get the admin MFA gate and sysadmin-only API surface. */
export const PRIVILEGED_ROLES: readonly Role[] = [ROLES.SYSADMIN, ROLES.ADMIN];

/** Roles that own the standalone (sysadmin) workspace. */
export const SUPER_ADMIN_ROLES: readonly Role[] = [ROLES.SYSADMIN];

export function isPrivileged(role: string | undefined | null): boolean {
  return !!role && PRIVILEGED_ROLES.includes(role as Role);
}
export function isSuperAdmin(role: string | undefined | null): boolean {
  return !!role && SUPER_ADMIN_ROLES.includes(role as Role);
}
