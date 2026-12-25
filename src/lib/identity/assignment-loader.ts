// src/lib/identity/assignment-loader.ts
//
// Unified loader for all assignment-like tables. Normalizes appointments,
// teaching_assignments, and organizational_memberships onto the same shape as
// user_assignments so the workspace resolver treats every responsibility as an
// eligible workspace instance.
//
// Every row must include: role, scope_type, scope_id, status, valid_from,
// valid_until (nullable).

import { query } from "@/lib/postgres";

export interface AssignmentRow {
  role: string;
  scope_type: string;
  scope_id: string | null;
  status: string;
  valid_from: string | Date;
  valid_until: string | Date | null;
}

export async function loadAssignments(userId: string): Promise<AssignmentRow[]> {
  const rows: AssignmentRow[] = [];

  // 1. user_assignments (backfilled from users.role / user_roles by migration)
  try {
    const { rows: ua } = await query<AssignmentRow>(
      `SELECT role, scope_type, scope_id, status, valid_from, valid_until
         FROM public.user_assignments WHERE user_id = $1`,
      [userId],
    );
    rows.push(...ua);
  } catch {
    // table may not exist yet in environments without migration applied
  }

  // 2. appointments (leadership appointments, e.g. HOD per department)
  try {
    const { rows: ap } = await query<AssignmentRow>(
      `SELECT appointment_type AS role, scope_type, scope_id, status,
              valid_from, valid_until
         FROM public.appointments WHERE user_id = $1`,
      [userId],
    );
    rows.push(...ap);
  } catch {}

  // 3. teaching_assignments (faculty teaching a course offering)
  try {
    const { rows: ta } = await query<AssignmentRow>(
      `SELECT 'faculty' AS role, scope_type, scope_id, status,
              valid_from, valid_until
         FROM public.teaching_assignments WHERE user_id = $1`,
      [userId],
    );
    rows.push(...ta);
  } catch {}

  // 4. organizational_memberships (org/committee memberships)
  try {
    const { rows: om } = await query<AssignmentRow>(
      `SELECT membership_type AS role, scope_type, scope_id, status,
              valid_from, valid_until
         FROM public.organizational_memberships WHERE user_id = $1`,
      [userId],
    );
    rows.push(...om);
  } catch {}

  return rows;
}
