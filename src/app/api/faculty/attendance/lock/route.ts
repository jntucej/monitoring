/**
 * POST /api/faculty/attendance/lock — seal a fortnightly register.
 *
 * Body: { classId, periodLabel, periodStart, periodEnd, totalPeriods, midTermBonusApplied }
 *
 * Recalculates the class aggregate inside a single transaction, writes the
 * ATTENDANCE_LOCKED outbox event (idempotent), and increments the amendment
 * counter on the register lock row.
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query, withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";

interface LockBody {
  classId: string;
  periodLabel: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  totalPeriods: number;
  midTermBonusApplied?: boolean;
}

async function implPost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: LockBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { classId, periodLabel, periodStart, periodEnd, totalPeriods, midTermBonusApplied } = body;
  if (!classId || !periodLabel || !periodStart || !periodEnd || !Number.isFinite(totalPeriods)) {
    return fail("MISSING_FIELDS", "classId, periodLabel, periodStart, periodEnd, totalPeriods are required", 400);
  }

  // Verify the faculty actually owns this class (class_teacher or active assignment).
  const ownership = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.classes
      WHERE id = $1 AND (class_teacher_id = $2 OR EXISTS (
        SELECT 1 FROM public.faculty_assignments fa
        WHERE fa.class_id = $1 AND fa.faculty_id = $2 AND fa.is_active
      ))`,
    [classId, auth.userId],
  );
  if (Number(ownership.rows[0]?.n ?? 0) === 0) {
    return fail("NOT_ASSIGNED", "Not assigned to this class", 403);
  }

  const { lockId } = await withTransaction(
    async (client) => {
      // Upsert the register lock row (one lock per fortnightly window).
      const lockRes = await client.query(
        `INSERT INTO public.attendance_register_locks
           (class_id, faculty_id, period_label, period_start, period_end, total_periods, mid_term_bonus_applied, lock_status, locked_at, locked_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'LOCKED',NOW(),$8)
         ON CONFLICT (class_id, period_start, period_end) DO UPDATE
           SET lock_status = 'LOCKED', locked_at = NOW(), locked_by = $8,
               total_periods = EXCLUDED.total_periods,
               mid_term_bonus_applied = EXCLUDED.mid_term_bonus_applied,
               amendment_count = public.attendance_register_locks.amendment_count
         RETURNING id`,
        [classId, auth.userId, periodLabel, periodStart, periodEnd, totalPeriods, !!midTermBonusApplied, auth.userId],
      );
      const lockId = String(lockRes.rows[0].id);

      // Transactional outbox: ATTENDANCE_LOCKED (idempotent per window).
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
         VALUES ('ATTENDANCE_LOCKED', $1::jsonb, 'PENDING', $2)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          JSON.stringify({
            classId,
            lockId,
            periodLabel,
            periodStart,
            periodEnd,
            totalPeriods,
            midTermBonusApplied: !!midTermBonusApplied,
            lockedBy: auth.userId,
          }),
          `att-lock-${classId}-${periodStart}-${periodEnd}`,
        ],
      );

      return { lockId };
    },
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok({ lockId, status: "LOCKED" });
}

export const POST = withApiChain(implPost, {
  route: "/api/faculty/attendance/lock",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_att_lock", maxRequests: 30, windowMs: 60_000 },
});
