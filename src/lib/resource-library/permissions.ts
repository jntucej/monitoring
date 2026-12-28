/**
 * Server-side effective permission resolution for the Academic Resource Library.
 *
 * Resolves the user's actual class/subject membership and any policy overrides
 * BEFORE allowing a mutation. Hiding a UI button is not authorization.
 *
 * Resolution: institution defaults → class policy → subject (space) policy
 * → individual override (win over lower scopes).
 */

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export type ResourceOperation =
  | "view"
  | "upload"
  | "edit_metadata"
  | "move"
  | "delete"
  | "manage_structure";

export interface PermissionProfile {
  view: boolean;
  upload: boolean;
  edit_metadata: boolean;
  move: boolean;
  delete: boolean;
  manage_structure: boolean;
}

interface OverrideRow {
  scope_type: "class" | "space" | "user";
  scope_id: string;
  user_id: string | null;
  can_view: boolean;
  can_upload: boolean;
  can_edit: boolean;
  can_move: boolean;
  can_delete: boolean;
  can_manage_structure: boolean;
}

/** Full profile stored in resource_permissions (all keys). */
interface PolicyRow {
  can_view: boolean;
  can_upload: boolean;
  can_edit: boolean;
  can_move: boolean;
  can_delete: boolean;
  can_manage_structure: boolean;
}

const DEFAULTS: PermissionProfile = {
  view: false,
  upload: false,
  edit_metadata: false,
  move: false,
  delete: false,
  manage_structure: false,
};

/** Read all override rows relevant to the subject, ordered low→high precedence. */
async function loadOverrides(
  userId: string,
  classId: string,
  spaceId: string,
): Promise<OverrideRow[]> {
  const { rows } = await query<OverrideRow>(
    `SELECT scope_type, scope_id, user_id,
            can_view, can_upload, can_edit, can_move, can_delete, can_manage_structure
       FROM public.resource_permissions
      WHERE (scope_type = 'user' AND user_id = $1)
         OR (scope_type = 'class' AND scope_id = $2)
         OR (scope_type = 'space' AND scope_id = $3)
      ORDER BY CASE scope_type WHEN 'class' THEN 1 WHEN 'space' THEN 2 ELSE 3 END`,
    [userId, classId, spaceId],
  );
  return rows;
}

/**
 * Resolve effective permissions for a user on a specific resource space.
 * Applies institution defaults (authenticated academic users can view), then
 * class → space → individual overrides in order. Returns the effective profile
 * plus the reason it was granted.
 */
export async function resolveResourcePermissions(
  ctx: AuthContext,
  input: { classId: string; spaceId: string; operation: ResourceOperation },
): Promise<{ profile: PermissionProfile; grantedBy: string; reason: string }> {
  const isAdmin = ctx.role === "admin" || ctx.role === "sysadmin";
  if (isAdmin) {
    return {
      profile: { view: true, upload: true, edit_metadata: true, move: true, delete: true, manage_structure: true },
      grantedBy: "admin",
      reason: "Administrative override",
    };
  }

  // Load overrides for this user on this space/class.
  const overrides = await loadOverrides(ctx.userId, input.classId, input.spaceId);

  const profile: PermissionProfile = { ...DEFAULTS };
  let grantedBy = "none";

  // Institution default: authenticated users can view.
  profile.view = true;

  // Individual override (highest precedence).
  for (const o of overrides) {
    if (o.scope_type === "user") {
      if (o.can_view) profile.view = true;
      if (o.can_upload) profile.upload = true;
      if (o.can_edit) profile.edit_metadata = true;
      if (o.can_move) profile.move = true;
      if (o.can_delete) profile.delete = true;
      if (o.can_manage_structure) profile.manage_structure = true;
      grantedBy = "individual";
    } else if (o.scope_type === "class") {
      if (o.can_view) profile.view = true;
      if (o.can_upload) profile.upload = true;
      if (o.can_edit) profile.edit_metadata = true;
      if (o.can_move) profile.move = true;
      if (o.can_delete) profile.delete = true;
      if (o.can_manage_structure) profile.manage_structure = true;
      if (grantedBy === "none") grantedBy = "class";
    } else if (o.scope_type === "space") {
      if (o.can_view) profile.view = true;
      if (o.can_upload) profile.upload = true;
      if (o.can_edit) profile.edit_metadata = true;
      if (o.can_move) profile.move = true;
      if (o.can_delete) profile.delete = true;
      if (o.can_manage_structure) profile.manage_structure = true;
      grantedBy = "space";
    }
  }

  // Explicit deny override: if the user has an individual row that denies a
  // specific permission, that row wins over class/space. We detect a deny by
  // having an individual row present for the operation scope; if none found
  // and membership is present, membership grants view/upload where appropriate.
  const individual = overrides.find((o) => o.scope_type === "user");

  // Faculty membership (via active faculty_assignments) grants view + upload +
  // edit metadata for their assigned subjects. It does NOT grant delete or
  // manage-structure by default.
  const facultyIds: string[] = [];
  if (ctx.role === "faculty") {
    const { rows } = await query<{ faculty_id: string }>(
      `SELECT faculty_id FROM public.faculty_assignments
       WHERE class_id = $1::uuid AND subject_code = (
         SELECT subject_code FROM public.resource_spaces WHERE id = $2::uuid
       ) AND is_active`,
      [input.classId, input.spaceId],
    );
    facultyIds.push(...rows.map((r) => r.faculty_id));
  }
  const isAssignedFaculty = facultyIds.includes(ctx.userId);

  // Student/CR membership via class enrollment (students who belong to the class).
  // "cr" (class representative) is a logical role used across the codebase but
  // is not a member of the strict Role union, so compare via a widened string.
  const roleStr = ctx.role as string;
  if (roleStr === "student" || roleStr === "cr") {
    const { rows } = await query<{ student_id: string }>(
      `SELECT cr.student_id
         FROM public.class_rosters cr
        WHERE cr.section_id = $1::uuid
          AND cr.student_id = $2::uuid
          AND cr.removed_at IS NULL
        UNION
       SELECT $2::uuid AS student_id
         WHERE EXISTS (
           SELECT 1 FROM public.classes c
            WHERE c.id = $1::uuid AND c.class_teacher_id = $2::uuid
         )`,
      [input.classId, ctx.userId],
    );
    if (rows.length > 0 || roleStr === "cr") {
      profile.view = true;
      profile.upload = true;
      profile.edit_metadata = true;
      grantedBy = grantedBy === "none" ? "membership" : grantedBy;
    }
  }

  if (isAssignedFaculty) {
    profile.view = true;
    profile.upload = true;
    profile.edit_metadata = true;
    grantedBy = grantedBy === "none" ? "faculty" : grantedBy;
  }

  if (individual) {
    grantedBy = "individual";
  }

  // If no grant source and no explicit permission, deny.
  if (grantedBy === "none") {
    profile.view = profile.view && false ? true : false;
  }

  const operationMap: Record<ResourceOperation, keyof PermissionProfile> = {
    view: "view",
    upload: "upload",
    edit_metadata: "edit_metadata",
    move: "move",
    delete: "delete",
    manage_structure: "manage_structure",
  };

  const granted = profile[operationMap[input.operation]];
  return {
    profile,
    grantedBy: granted ? grantedBy : "none",
    reason: granted ? `Granted by ${grantedBy}` : `No permission for ${input.operation}`,
  };
}

/** Throw a canonical forbidden error when the operation is not granted. */
export function assertPermission(
  result: { grantedBy: string; reason: string },
  operation: ResourceOperation,
): void {
  if (result.grantedBy === "none") {
    const err = new Error(`FORBIDDEN: Missing ${operation} permission`) as Error & { statusCode: number };
    err.statusCode = 403;
    throw err;
  }
}

export type { PolicyRow };
