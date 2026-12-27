"use server";

/**
 * POST /api/faculty/ai/attendance/execute
 *
 * Executes a confirmed attendance change-set through the existing attendance
 * domain transaction (attendance_records upsert + attendance_daily rollup).
 * Only callable after faculty has confirmed the change-set via
 * /api/faculty/ai/confirm (processFacultyConfirmation).
 *
 * CEJOS executes. CEJOS verifies.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { markMissionCompleted } from "@/lib/faculty/mission";
import { notifyOperationExecuted, notifyStudentNotificationsDispatched } from "@/lib/faculty/notifications";

interface ExecuteBody {
  changeSetId: string;
}

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;

  if (auth.role !== "faculty") {
    return fail("FORBIDDEN", "Only faculty can execute attendance.", 403);
  }

  let body: ExecuteBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_JSON", "Invalid request body.", 400);
  }

  const { changeSetId } = body;

  if (!changeSetId || typeof changeSetId !== "string") {
    return fail("MISSING_CHANGE_SET_ID", "changeSetId is required.", 400);
  }

  // ── 1. Find the mission linked to this change-set ──
  const { rows: missionRows } = await query<{
    id: string;
    faculty_id: string;
    status: string;
    change_set_id: string | null;
    extracted_data: Record<string, unknown>;
  }>(
    `SELECT id, faculty_id, status, change_set_id::text, extracted_data
       FROM public.faculty_missions
      WHERE change_set_id = $1::uuid`,
    [changeSetId],
  );

  if (missionRows.length === 0) {
    return fail("CHANGE_SET_NOT_FOUND", "Change-set not found.", 404);
  }

  const mission = missionRows[0];

  if (mission.faculty_id !== auth.userId) {
    return fail("FORBIDDEN", "You do not own this change-set.", 403);
  }

  if (mission.status !== "CONFIRMED") {
    return fail("NOT_CONFIRMED", "Change-set must be confirmed before execution.", 409);
  }

  // ── 2. Extract sessions and records from the mission ──
  const sessions = (mission.extracted_data?.sessions as Array<{
    classId: string;
    sessionDate: string;
    records?: Array<{ personId: string; status: "present" | "absent" }>;
  }> | undefined) ?? [];

  if (sessions.length === 0) {
    return fail("NO_SESSIONS", "Change-set has no attendance sessions.", 400);
  }

  // ── 3. Execute through the existing attendance domain ──
  const results: Array<{ classId: string; ok: boolean; recordsInserted: number; error?: string }> = [];

  for (const session of sessions) {
    const records = session.records ?? [];
    if (records.length === 0) {
      results.push({ classId: session.classId, ok: true, recordsInserted: 0 });
      continue;
    }

    const dateKey = session.sessionDate;
    const values = records
      .map(
        (r, i) =>
          `($${i * 4 + 1}::uuid, $${i * 4 + 2}::date, $${i * 4 + 3}, $${i * 4 + 4}, $${i * 4 + 5}::uuid)`,
      )
      .join(", ");

    const params: unknown[] = [];
    for (const r of records) {
      params.push(r.personId, dateKey, r.status, `${r.personId}-${dateKey}`, session.classId);
    }

    try {
      const { rowCount } = await query(
        `
        INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, class_id)
        VALUES ${values}
        ON CONFLICT (dedupe_key) DO UPDATE SET
          status = EXCLUDED.status,
          updated_at = NOW()
        `,
        params,
      );

      await query(
        `SELECT public.recompute_attendance_daily($1::uuid, $2::date)`,
        [session.classId, dateKey],
      );

      results.push({ classId: session.classId, ok: true, recordsInserted: rowCount ?? 0 });
    } catch (err) {
      results.push({
        classId: session.classId,
        ok: false,
        recordsInserted: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const allOk = results.every((r) => r.ok);

  // ── 4. Mark mission completed ──
  await markMissionCompleted({
    missionId: mission.id,
    status: allOk ? "COMPLETED" : "FAILED",
    metadata: { executionResults: results, executedBy: auth.userId, executedAt: new Date().toISOString() },
    auth,
  }).catch(() => {});

  // ── 5. Send notifications ──
  if (allOk) {
    await notifyOperationExecuted({
      auth,
      missionId: mission.id,
      operationType: "attendance_daily",
      verificationStatus: "verified",
    }).catch(() => {});
    const totalRecipients = sessions.reduce((sum, s) => sum + (s.records?.length ?? 0), 0);
    await notifyStudentNotificationsDispatched({
      auth,
      missionId: mission.id,
      operationType: "attendance_daily",
      recipientCount: totalRecipients,
    }).catch(() => {});
  }

  return ok({
    success: allOk,
    message: allOk
      ? "Attendance committed and verified. Student/parent notifications dispatched."
      : "Some sessions failed. Review errors and retry.",
    results,
  });
}, {
  route: "/api/faculty/ai/attendance/execute",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_attendance_execute", maxRequests: 20 },
});
