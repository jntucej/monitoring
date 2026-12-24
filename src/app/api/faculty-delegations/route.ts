// src/app/api/faculty-delegations/route.ts
//
// CRUD for faculty_delegations — "a senior (HOD/VP/Principal) assigns a
// faculty below them to check/verify their classes during a window."
//
// The resolution kernel (src/lib/delegation-resolver.ts) reads these rows
// to answer "who actually acts for person X right now."

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

const SENIOR_ROLES = new Set([
  "principal",
  "vice_principal",
  "hod",
  "dean",
  "exam_superintendent",
  "admin",
  "sysadmin",
]);

interface FacultyDelegationRow {
  id: string;
  faculty_id: string;
  delegate_faculty_id: string;
  delegate_label: string;
  leave_type: string;
  window_start: string;
  window_end: string;
  handover_notes: string | null;
  status: string;
  requested_at: string;
  faculty_name?: string | null;
  delegate_name?: string | null;
}

function getDelegationsSql(
  whereExtra: string,
  params: unknown[]
): string {
  const base = `SELECT fd.*,
            f.name AS faculty_name,
            d.name AS delegate_name
       FROM public.faculty_delegations fd
       LEFT JOIN public.users f ON f.id = fd.faculty_id
       LEFT JOIN public.users d ON d.id = fd.delegate_faculty_id`;
  return whereExtra ? `${base} WHERE ${whereExtra}` : base;
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  const isSenior = SENIOR_ROLES.has(auth.role);

  // Non-senior callers see only their own delegations (as faculty or as delegate).
  const whereExtra = isSenior
    ? ""
    : `(fd.faculty_id = $1::uuid OR fd.delegate_faculty_id = $1::uuid)`;
  const params = isSenior ? [] : [auth.userId];

  const { rows } = await query<FacultyDelegationRow>(
    `${getDelegationsSql(whereExtra, params)}
     ORDER BY fd.window_start DESC NULLS LAST`,
    params,
  );

  return ok({ data: rows });
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  const isSenior = SENIOR_ROLES.has(auth.role);
  const body = await req.json().catch(() => ({}));

  const {
    facultyId,
    delegateFacultyId,
    delegateLabel,
    leaveType,
    windowStart,
    windowEnd,
    handoverNotes,
  } = body as {
    facultyId?: string;
    delegateFacultyId?: string;
    delegateLabel?: string;
    leaveType?: string;
    windowStart?: string;
    windowEnd?: string;
    handoverNotes?: string;
  };

  if (!facultyId || !delegateFacultyId || !leaveType || !windowStart || !windowEnd) {
    return fail(
      "VALIDATION_ERROR",
      "facultyId, delegateFacultyId, leaveType, windowStart, windowEnd are required",
      400,
    );
  }
  // Non-senior users may only delegate for themselves.
  if (!isSenior && facultyId !== auth.userId) {
    return fail("FORBIDDEN", "You may only delegate for yourself", 403);
  }

  // Validate both users exist and are active.
  const { rows: facultyRows } = await query<{ id: string; name: string }>(
    `SELECT id, name FROM public.users WHERE id = $1::uuid AND status = 'ACTIVE' LIMIT 1`,
    [facultyId],
  );
  if (facultyRows.length === 0) {
    return fail("NOT_FOUND", "Faculty not found or inactive", 404);
  }
  const { rows: delegateRows } = await query<{ id: string; name: string }>(
    `SELECT id, name FROM public.users WHERE id = $1::uuid AND status = 'ACTIVE' LIMIT 1`,
    [delegateFacultyId],
  );
  if (delegateRows.length === 0) {
    return fail("NOT_FOUND", "Delegate faculty not found or inactive", 404);
  }
  if (facultyId === delegateFacultyId) {
    return fail("VALIDATION_ERROR", "Cannot delegate to yourself", 400);
  }

  const { rows } = await query<FacultyDelegationRow>(
    `INSERT INTO public.faculty_delegations
       (faculty_id, delegate_faculty_id, delegate_label, leave_type,
        window_start, window_end, handover_notes, status)
     VALUES ($1::uuid, $2::uuid, $3, $4, $5::date, $6::date, $7, 'active')
     RETURNING id, faculty_id, delegate_faculty_id, delegate_label, leave_type,
               window_start, window_end, handover_notes, status, requested_at`,
    [
      facultyId,
      delegateFacultyId,
      delegateLabel ?? delegateRows[0].name,
      leaveType,
      windowStart,
      windowEnd,
      handoverNotes ?? null,
    ],
  );

  return ok({ data: rows[0] }, 201);
}

export const GET = withAuthorization(handleGet);
export const POST = withMutationGuard(handlePost);
