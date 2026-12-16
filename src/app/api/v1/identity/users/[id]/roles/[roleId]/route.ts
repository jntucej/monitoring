import { withIamAuth, withIamMutation } from "@/lib/identity/authz";
import type { IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { userService } from "@/lib/identity/services";
import { ok, notFound, bad } from "@/lib/identity/envelope";
import { query } from "@/lib/postgres";

export const dynamic = "force-dynamic";

/**
 * Remove a secondary role grant from a user's user_roles row.
 *
 * The primary role (users.role) is never removed — a user must always
 * have exactly one primary institutional role. Only secondary grants
 * in user_roles (multi-role) are removed here.
 *
 *  1. Validate the user and role codes exist in the DB.
 *  2. If the role is the user's PRIMARY role (users.role), reject:
 *     primary role changes go through PATCH /users/[id], not here.
 *  3. Otherwise DELETE the user_roles row (the actual multi-role grant).
 */
async function handleDELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; roleId: string }> },
  actor: IamActor,
) {
  const { id, roleId } = await params;

  // Strip the "role-" prefix the service layer adds to role IDs.
  const roleCode = roleId.startsWith("role-") ? roleId.slice(5) : roleId;

  // Validate the user exists (real DB, not the in-memory mock).
  const { rows: userRows } = await query<{ id: string; role: string }>(
    `SELECT id, role FROM public.users WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
    [id],
  );
  if (!userRows[0]) return notFound("user not found");
  const user = userRows[0];

  // Reject attempting to remove the primary role via this endpoint.
  if (user.role === roleCode) {
    return bad(
      "PRIMARY_ROLE",
      `${roleCode} is the user's primary role. Use PATCH /users/${id} to change it.`,
      409,
    );
  }

  // Remove the secondary grant from user_roles.
  const delRes = await query(
    `DELETE FROM public.user_roles WHERE user_id = $1 AND role = $2 RETURNING role`,
    [id, roleCode],
  );

  // The row may not exist (role was never granted, or only the primary role
  // was set). That is not an error — return success with removed: false.
  const removed = delRes.rowCount !== null && delRes.rowCount > 0;

  return ok({
    removed,
    user: {
      id: user.id,
      role: user.role,
    },
    roleCode,
    actorId: actor.userId,
  });
}

export const DELETE = withIamMutation("manage_users", handleDELETE);
