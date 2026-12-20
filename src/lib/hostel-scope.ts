// src/lib/hostel-scope.ts
// Block-scoped hostel data isolation.
//
// A user with `users.assigned_hostel` set may only see that block.
// Privileged roles (admin / sysadmin / principal) see every block.
// Anyone else with no assigned hostel sees nothing.

import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

export const HOSTEL_PRIVILEGED_ROLES = new Set([
  "admin",
  "sysadmin",
  "principal",
]);

/**
 * Resolve the hostel block the caller is allowed to see.
 *
 * - null      → privileged; may see every block
 * - string    → scoped to that block code
 * - undefined → not privileged and no assigned hostel; may see nothing
 */
export async function allowedHostelBlock(
  auth: AuthContext,
): Promise<string | null | undefined> {
  if (HOSTEL_PRIVILEGED_ROLES.has(auth.role)) return null;

  const { rows } = await query<{ assigned_hostel: string | null }>(
    `SELECT assigned_hostel FROM public.users WHERE id = $1::uuid LIMIT 1`,
    [auth.userId],
    { currentRole: auth.role, currentUserId: auth.userId },
  );

  return rows[0]?.assigned_hostel ?? undefined;
}
