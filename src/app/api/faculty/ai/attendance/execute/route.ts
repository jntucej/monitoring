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
import { query, withTransaction } from "@/lib/postgres";
import { randomUUID } from "crypto";
import { startExecution, completeExecution } from "@/lib/faculty/mission";
import { notifyOperationExecuted } from "@/lib/faculty/notifications";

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
    class_id: string;
    classId?: string;
    session_date: string;
    sessionDate?: string;
    records?: Array<{ personId: string; status: "present" | "absent" }>;
  }> | undefined) ?? [];

  if (sessions.length === 0) {
    return fail("NO_SESSIONS", "Change-set has no attendance sessions.", 400);
  }

  // ── 3. Execute all sessions atomically through the attendance domain ──
  // A confirmed change-set must carry per-student records. Preparation only
  // gathers the roster; statuses arrive with the evidence intake. If a session
  // has no records, executing it would silently no-op while reporting success,
  // so that is a hard failure rather than a skipped session.
  const sessionsWithoutRecords = sessions.filter((s) => (s.records?.length ?? 0) === 0);
  if (sessionsWithoutRecords.length > 0) {
    await completeExecution({
      missionId: mission.id,
      verified: false,
      failureInfo: {
        reason: "NO_RECORDS",
        sessionsWithoutRecords: sessionsWithoutRecords.length,
        executedAt: new Date().toISOString(),
      },
      auth,
    });
    return fail(
      "NO_RECORDS",
      "Confirmed change-set contains sessions with no attendance records. Nothing was committed.",
      409,
    );
  }

  const txRef = randomUUID();
  await startExecution({ missionId: mission.id, txRef, auth });

  const results: Array<{ classId: string; ok: boolean; recordsInserted: number; error?: string }> = [];

  try {
    await withTransaction(async (client) => {
      for (const session of sessions) {
        const classId = session.class_id ?? session.classId;
        const dateKey = session.session_date ?? session.sessionDate;
        const records = session.records ?? [];

        const values = records
          .map(
            (r, i) =>
              `($${i * 5 + 1}::uuid, $${i * 5 + 2}::date, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5}::uuid)`,
          )
          .join(", ");

        const params: unknown[] = [];
        for (const r of records) {
          // dedupe_key is personId-YYYY-MM-DD repo-wide (one row per person per
          // day). Diverging here would duplicate rows the take UI already wrote.
          params.push(r.personId, dateKey, r.status, `${r.personId}-${dateKey}`, classId);
        }

        const { rowCount } = await client.query(
          `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, class_id)
           VALUES ${values}
           ON CONFLICT (dedupe_key) DO UPDATE SET
             status = EXCLUDED.status,
             class_id = COALESCE(attendance_records.class_id, EXCLUDED.class_id),
             updated_at = NOW()`,
          params,
        );

        await client.query(
          `SELECT public.recompute_attendance_daily($1::uuid, $2::date)`,
          [classId, dateKey],
        );

        results.push({ classId, ok: true, recordsInserted: rowCount ?? 0 });
      }
    }, { currentUserId: auth.userId, currentRole: auth.role });
  } catch (err) {
    results.push({
      classId: "transaction",
      ok: false,
      recordsInserted: 0,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  const allOk = results.length > 0 && results.every((r) => r.ok);

  // ── 4. Verify and finalize mission state ──
  await completeExecution({
    missionId: mission.id,
    verified: allOk,
    failureInfo: { executionResults: results, executedBy: auth.userId, executedAt: new Date().toISOString() },
    auth,
  });

  // ── 5. Send notifications ──
  if (allOk) {
    await notifyOperationExecuted({
      auth,
      missionId: mission.id,
      operationType: "attendance_daily",
      verificationStatus: "verified",
    }).catch(() => {});
    // Student notifications are intentionally not dispatched here: the
    // confirmed change-set currently contains roster metadata, not resolved
    // student/parent recipients. Firing this event would be a false claim.
  }

  return ok({
    success: allOk,
    message: allOk
      ? "Attendance committed and verified."
      : "Some sessions failed. Review errors and retry.",
    results,
  });
}, {
  route: "/api/faculty/ai/attendance/execute",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_attendance_execute", maxRequests: 20 },
});
