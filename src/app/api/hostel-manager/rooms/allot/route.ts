// /api/hostel-manager/rooms/allot/route.ts
// Room allotment + vacate (STEP 3.7): hostel_manager / deputy_warden /
// chief_warden assign rooms within their block + gender scope. Vacate and
// allot both write audit.
//
// Schema (20270131000032): hostel_room_allotments has block_id, room_number,
// status ('pending'|'allotted'|'vacated'), allotted_by, allotted_at — there
// is no separate vacated_at/reason column; a vacate sets status='vacated'.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  resolveHostelScope,
  resolveStudentHostelByUserId,
  scopeAllowsStudent,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    studentId?: string;
    roomNumber?: string;
    hostelBlock?: string;
    vacate?: boolean;
    reason?: string;
  } | null;
  if (!body?.studentId) {
    return fail("VALIDATION_ERROR", "studentId required", 400);
  }

  // Block + gender scope: admin/sysadmin are campus-wide; every other role
  // here is hostel-scoped and may only act on students inside their
  // block + gender (fail-closed on unknown block/gender).
  const scope = await resolveHostelScope(auth);
  const info = await resolveStudentHostelByUserId(body.studentId);
  if (!scope.isPrivileged && !scopeAllowsStudent(scope, info)) {
    return fail("FORBIDDEN_HOSTEL_SCOPE", "Student is outside your hostel block/gender scope", 403);
  }

  // The student's current block is authoritative; the body block is honored
  // only for privileged callers acting on students without an assigned block.
  const block = info.block ?? body.hostelBlock;
  if (!block) {
    return fail("VALIDATION_ERROR", "Student has no hostel block and no hostelBlock supplied", 400);
  }

  if (body.vacate) {
    const { rows } = await query(
      `UPDATE public.hostel_room_allotments
          SET status = 'vacated', allotted_at = now()
        WHERE student_id = $1::uuid AND block_id = $2 AND status <> 'vacated'
        RETURNING id`,
      [body.studentId, block],
    );
    if (rows.length === 0) return fail("NOT_FOUND", "No active allotment found", 404);
    await recordMutationAudit({
      actorId: auth.userId, roleContext: auth.role, action: "room_vacate",
      resource: "hostel_room_allotments", resourceId: body.studentId,
      afterState: { block, reason: body.reason?.trim() || null },
    });
    return ok({ vacated: body.studentId });
  }

  if (!body.roomNumber) {
    return fail("VALIDATION_ERROR", "roomNumber required for allot", 400);
  }

  // One active allotment per student + block: update in place when one
  // exists, otherwise insert (the table has no unique constraint to rely
  // on, so the conflict is handled explicitly).
  const { rows: existing } = await query<{ id: string }>(
    `SELECT id FROM public.hostel_room_allotments
      WHERE student_id = $1::uuid AND block_id = $2 AND status <> 'vacated'
      LIMIT 1`,
    [body.studentId, block],
  );
  let rows: { id: string }[];
  if (existing.length > 0) {
    const qUpdate = await query(
      `UPDATE public.hostel_room_allotments
          SET room_number = $3, status = 'allotted', allotted_by = $4::uuid, allotted_at = now()
        WHERE id = $1
        RETURNING id`,
      [existing[0].id, body.studentId, block, body.roomNumber, auth.userId],
    );
    rows = qUpdate.rows;
  } else {
    const qInsert = await query(
      `INSERT INTO public.hostel_room_allotments
           (student_id, block_id, room_number, status, allotted_by)
         VALUES ($1::uuid, $2, $3, 'allotted', $4::uuid)
         RETURNING id`,
      [body.studentId, block, body.roomNumber, auth.userId],
    );
    rows = qInsert.rows;
  }
  await recordMutationAudit({
    actorId: auth.userId, roleContext: auth.role, action: "room_allot",
    resource: "hostel_room_allotments", resourceId: body.studentId,
    afterState: { block, roomNumber: body.roomNumber },
  });
  return ok(rows[0]);
}

export const POST = withRateLimit(
  withMutationGuard(implPost, {
    requiredRole: ["hostel_manager", "deputy_warden", "chief_warden", "admin", "sysadmin"],
  }),
  { keyPrefix: "hostel-rooms", maxRequests: 10, windowMs: 60_000 },
);
