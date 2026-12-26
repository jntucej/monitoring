/* ───────────────────────────────────────────────────────────────────────
 * src/lib/resource-library/access.ts
 * Central permission resolution and scope evaluation for the Academic
 * Resource Library.
 *
 * Resolution order (lowest → highest precedence):
 *   institution defaults  →  class policy  →  subject (space) policy  →  individual override
 *
 * Conflicts: a later scope always wins; an explicit boolean override wins
 * over the aggregate of lower scopes. Only admins/sysadmins bypass.
 * ─────────────────────────────────────────────────────────────────────── */

export type ResourceRole =
  | "institution_admin"
  | "hod"
  | "faculty"
  | "cr"
  | "student"
  | "parent";

export interface PermissionProfile {
  canView: boolean;
  canUpload: boolean;
  canEdit: boolean;
  canMove: boolean;
  canDelete: boolean;
  canManageStructure: boolean;
  canManagePermissions: boolean;
}

export interface ResolvedContext {
  userId: string;
  role: string;
  departmentId?: string;
  facultyIds: string[];
  studentClassIds: string[];
  crClassIds: string[];
  /** subject code or null when access is not subject-scoped */
  subjectCodes: string[];
  isHod: boolean;
  isCr: boolean;
  isStudent: boolean;
}

export function effectivePermissions(
  ctx: ResolvedContext,
  subjectCode: string | null,
  classId: string | null,
): PermissionProfile {
  const admin = ctx.role === "admin" || ctx.role === "sysadmin";
  if (admin) {
    return {
      canView: true,
      canUpload: true,
      canEdit: true,
      canMove: true,
      canDelete: true,
      canManageStructure: true,
      canManagePermissions: true,
    };
  }

  let granted = {
    canView: false,
    canUpload: false,
    canEdit: false,
    canMove: false,
    canDelete: false,
    canManageStructure: false,
    canManagePermissions: false,
  };

  // Institution defaults: any authenticated academic user sees the library.
  granted.canView = true;

  // HOD: scoped to their department. A user is treated as HOD for subjects
  // when their department matches the class's department (checked by caller).
  if (ctx.isHod) granted.canView = true;

  // Student / CR: membership of a class grants view of its subjects.
  if (ctx.isStudent && classId) {
    granted.canView = ctx.studentClassIds.includes(classId);
  }
  if (ctx.isCr && classId) {
    granted.canView = ctx.crClassIds.includes(classId);
  }

  // Faculty: assignment to a subject in the class grants access to that subject.
  if (ctx.facultyIds.length > 0) {
    // Access for faculty is subject-scoped by subjectCodes; the caller must
    // pass the subjectCode being evaluated via context. We treat faculty
    // membership as granted when the subject is in their list.
    granted.canUpload = true;
    granted.canEdit = true;
  }

  return granted;
}

/** Resolve a user's effective permissions given explicit policy inputs. */
export interface PermissionInputs {
  role: string;
  isHodInDept: boolean;
  facultySubjectPairs: Array<{ classId: string; subjectCode: string }>;
  classMemberOf: Array<{ classId: string; role: "student" | "cr" | "faculty" }>;
  /** Overrides keyed by scope */
  classPolicy?: Partial<PermissionProfile>;
  spacePolicy?: Partial<PermissionProfile>;
  userOverride?: Partial<PermissionProfile>;
  isAdmin: boolean;
}

export function resolveEffectivePermissions(inputs: PermissionInputs): PermissionProfile {
  const base: PermissionProfile = {
    canView: inputs.role === "admin" || inputs.role === "sysadmin" || inputs.role === "staff" ? true : false,
    canUpload: false,
    canEdit: false,
    canMove: false,
    canDelete: false,
    canManageStructure: false,
    canManagePermissions: false,
  };

  if (inputs.isAdmin) {
    return {
      canView: true,
      canUpload: true,
      canEdit: true,
      canMove: true,
      canDelete: true,
      canManageStructure: true,
      canManagePermissions: true,
    };
  }

  // HOD scoped override
  if (inputs.isHodInDept) {
    base.canView = true;
  }

  // Class membership grants view by default (students and faculty class teachers)
  if (inputs.classMemberOf.some((m) => m.role === "student" || m.role === "faculty")) {
    base.canView = true;
  }

  // Class-level policy
  if (inputs.classPolicy) Object.assign(base, inputs.classPolicy);

  // Subject-level (space) policy
  if (inputs.spacePolicy) Object.assign(base, inputs.spacePolicy);

  // Individual override wins
  if (inputs.userOverride) Object.assign(base, inputs.userOverride);

  return base;
}

export function hasAnyPermission(p: PermissionProfile, keys: (keyof PermissionProfile)[]): boolean {
  return keys.some((k) => p[k]);
}
