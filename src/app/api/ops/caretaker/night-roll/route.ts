import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import {
  resolveHostelScope,
  scopeToStudentGender,
  type HostelScope,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/ops/caretaker/night-roll
 * Submits the block's nightly occupancy roll. Dedup via processed_events
 * {{block}}:{{date}}:NIGHT_ROLL. Any resident without an approved pass who is
 * marked absent -> UNEXPLAINED_ABSENCE_FLAGGED to DEPUTY_WARDEN.
 *
 * Block + gender isolation: admin/sysadmin may report for any block;
 * caretaker/hostel_manager are confined to their assigned block and, when
 * the scope is gender-specific, roll entries for students outside the
 * block or gender are dropped (fail-closed).
 */
const DEFAULT_BLOCK = "BOYS_HOSTEL";

async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => ({}))) as {
    block?: string;
    roll_date?: string;
    present_roll?: { student_id: string; present: boolean }[];
  };
  const rollDate = body.roll_date ?? new Date().toISOString().slice(0, 10);
  const presentRoll = Array.isArray(body.present_roll) ? body.present_roll : [];

  // Resolve the caller's scope. Privileged callers keep the historical
  // behaviour (body.block ?? default); scoped callers must have an assigned
  // block/gender and may only report for it.
  const scope: HostelScope = await resolveHostelScope(auth);
  let block = body.block ?? null;
  if (!scope.isPrivileged) {
    if (!scope.allowed) {
      return fail("NO_BLOCK_ASSIGNED", "No hostel block assigned to this account", 403);
    }
    if (block && scope.block && block.trim().toUpperCase() !== scope.block.trim().toUpperCase()) {
      return fail("FORBIDDEN_BLOCK", "You can only report for your assigned hostel block", 403);
    }
    block = block ?? scope.block ?? null;
    if (!block) {
      return fail("MISSING_BLOCK", "block is required (no assigned hostel block)", 400);
    }
  } else {
    block = block ?? DEFAULT_BLOCK;
  }

  // Keep only roll entries for students inside the caller's scope.
  let inScopeRoll = presentRoll;
  let outOfScopeDropped = 0;
  if (!scope.isPrivileged && presentRoll.length > 0) {
    const ids = presentRoll.map((p) => String(p.student_id)).filter(Boolean);
    const studentGender = scopeToStudentGender(scope.gender);
    const conds: string[] = [];
    const sqlParams: unknown[] = [ids];
    if (scope.block) {
      sqlParams.push(scope.block);
      conds.push(`UPPER(sd.hostel_block) = UPPER($${sqlParams.length})`);
    }
    if (studentGender) {
      sqlParams.push(studentGender);
      conds.push(`sd.gender = $${sqlParams.length}`);
    }
    const { rows } = await query<{ user_id: string }>(
      `SELECT DISTINCT sd.user_id::text AS user_id
         FROM public.student_details sd
        WHERE sd.user_id = ANY($1::uuid[])
          ${conds.join(" AND ")}`,
      sqlParams,
    );
    const allowed = new Set(rows.map((r) => r.user_id));
    inScopeRoll = presentRoll.filter((p) => allowed.has(String(p.student_id)));
    outOfScopeDropped = presentRoll.length - inScopeRoll.length;
  }

  const idempotencyKey = `${block}:${rollDate}:NIGHT_ROLL`;
  const dedup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [idempotencyKey],
  );
  if (dedup.rows.length > 0) {
    return ok({ duplicate: true, note: "DUPLICATE_IGNORED — night roll already submitted for this block+date" });
  }

  // Cross-reference absentees against location_passes (approved outing).
  const absent = inScopeRoll.filter((p) => !p.present).map((p) => p.student_id);
  let unexplained = 0;
  for (const sid of absent) {
    const pass = await query<{ s: string }>(
      `SELECT guardian_status AS s FROM location_passes
        WHERE user_id=$1::uuid AND admin_status='APPROVED'
          AND guardian_status IN ('APPROVED','APPROVED_PARENT')
          AND to_datetime > now()
        LIMIT 1`,
      [sid],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { s: string }[] }; });
    if (pass.rows.length === 0) unexplained++;
  }

  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,'caretaker','NIGHT_ROLL_SUBMITTED',$2)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [idempotencyKey, `${block}:${rollDate}`],
  );

  let flagged = false;
  if (unexplained > 0) {
    flagged = true;
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('UNEXPLAINED_ABSENCE_FLAGGED', $1, 'PENDING', 0, now(), $2)`,
      [
        JSON.stringify({
          block,
          roll_date: rollDate,
          unexplained_count: unexplained,
          absentees: absent,
          routed_to: "deputy_warden",
        }),
        idempotencyKey + ":FLAG",
      ],
    ).catch(() => {});
  }

  return ok({
    duplicate: false,
    submitted: true,
    block,
    presentCount: inScopeRoll.filter((p) => p.present).length,
    absentCount: absent.length,
    unexplainedAbsentCount: unexplained,
    unexplainedFlagged: flagged,
    outOfScopeDropped,
    note: flagged
      ? `UNEXPLAINED_ABSENCE_FLAGGED dispatched to Deputy Warden (${unexplained} resident(s))`
      : "Night roll submitted; all absentees on approved pass.",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/caretaker/night-roll",
  auth: "user",
  requiredRole: ["caretaker", "hostel_manager", "admin", "sysadmin"],
});
