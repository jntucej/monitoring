/**
 * POST /api/faculty/attendance/amend — post-lock register amendment
 * (self-healing). Commits a period-credit amendment on a LOCKED register,
 * recalculates the affected student's aggregate attendance inside a single
 * transaction, writes the ATTENDANCE_LOCKED (AMENDMENT) outbox event, and
 * auto-unlocks the student's Hall Ticket when the new aggregate crosses the
 * catalog eligibility threshold.
 *
 * Body: { lockId, studentId, periodsCredited, basis, note }
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query, withTransaction, getPostgresPool } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";

interface AmendBody {
  lockId: string;
  studentId: string;
  periodsCredited: number; // positive int (e.g. 2 periods)
  basis: string;           // free-text justification, stored in audit_note
  note?: string;
}

async function implPost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: AmendBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { lockId, studentId, periodsCredited, basis, note } = body;
  if (!lockId || !studentId || !Number.isFinite(periodsCredited) || periodsCredited <= 0 || !basis) {
    return fail("MISSING_FIELDS", "lockId, studentId, periodsCredited (>0), basis are required", 400);
  }

  // The lock must exist and be LOCKED; the amendment belongs to the faculty
  // who sealed the register.
  const pgPool = await getPostgresPool();
  const pgClient = await pgPool.connect();
  try {
    const lockRes = await pgClient.query(
      `SELECT id::text, class_id::text, faculty_id::text, lock_status, period_start::text, period_end::text
         FROM public.attendance_register_locks WHERE id = $1`,
      [lockId],
    );
    const lkRow = lockRes.rows[0];
    if (!lkRow) {
      pgClient.release();
      return fail("LOCK_NOT_FOUND", "Register lock not found", 404);
    }
    const lk = {
      id: String(lkRow.id),
      class_id: String(lkRow.class_id),
      faculty_id: String(lkRow.faculty_id),
      lock_status: String(lkRow.lock_status),
      period_start: String(lkRow.period_start),
      period_end: String(lkRow.period_end),
    };
    if (lk.lock_status !== "LOCKED") {
      pgClient.release();
      return fail("REGISTER_NOT_LOCKED", "Amendment requires a LOCKED register", 409);
    }
    if (lk.faculty_id !== auth.userId && !["hod", "admin", "sysadmin"].includes(auth.role)) {
      pgClient.release();
      return fail("FORBIDDEN", "Only the sealing faculty (or HOD/admin) can amend this register", 403);
    }

    const result = await withTransaction(
      async (client) => {
        // 1) Record the amendment (audit row).
        await client.query(
          `INSERT INTO public.attendance_amendments (lock_id, class_id, student_id, periods_credited, basis, audit_note, status, applied_by)
           VALUES ($1,$2,$3,$4,$5,$6,'APPLIED',$7)`,
          [lk.id, lk.class_id, studentId, periodsCredited, basis, note ?? basis, auth.userId] as unknown as string[],
        );

        // 2) Credit the periods as PRESENT records on the last day of the
        //    window (idempotent per student+window).
        // ATT-01/ATT-02: write the canonical lowercase dialect — the recompute
        //    below (and roster/upcoming readers) count status IN ('present','late');
        //    writing 'PRESENT' made these credit rows invisible to their own math.
        for (let i = 0; i < periodsCredited; i++) {
          await client.query(
            `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, meta, direction)
             VALUES ($1, $2, 'present', $3, $4, 'ENTRY')
             ON CONFLICT (dedupe_key) DO NOTHING`,
            [studentId, lk.period_end, `amend-${lk.class_id}-${studentId}-${lk.period_end}-${i}`, JSON.stringify({ amendment: true, basis })] as unknown as string[],
          );
        }

        // 3) Bump the register's amendment counter.
        await client.query(
          `UPDATE public.attendance_register_locks SET amendment_count = amendment_count + 1 WHERE id = $1`,
          [lk.id] as unknown as string[],
        );

        // 4) Recompute this student's aggregate for the window.
        const agg = await client.query(
          `SELECT COALESCE(SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END), 0)::int AS present,
                  COUNT(*)::int AS total
             FROM public.attendance_records
            WHERE person_id = $1::uuid
              AND date >= $2::date AND date <= $3::date`,
          [studentId, lk.period_start, lk.period_end] as unknown as string[],
        );
        const present = Number(agg.rows[0]?.present ?? 0);
        const total = Number(agg.rows[0]?.total ?? 0);
        const newPct = total > 0 ? Math.round((present / total) * 1000) / 10 : 0;

        // 5) Auto-unlock the Hall Ticket if the new aggregate meets the
        //    catalog attendance threshold (read live, never hardcoded).
        const threshold = await client.query(
          `SELECT config_payload->'attendance_policy'->>'min_cie_pct' AS th
             FROM public.policy_versions
            WHERE policy_domain = 'faculty_gatekeeper' AND status = 'ACTIVE'
            ORDER BY effective_window DESC NULLS LAST LIMIT 1`,
        );
        const th = threshold.rows[0]?.th ? Number(threshold.rows[0].th) : null;
        let hallTicketUnlocked = false;
        if (th != null && newPct >= th) {
          await client.query(
            `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
             VALUES ('HALL_TICKET_UNLOCKED', $1::jsonb, 'PENDING', $2)
             ON CONFLICT (idempotency_key) DO NOTHING`,
            [
              JSON.stringify({ studentId, classId: lk.class_id, newPct, threshold: th }),
              `hall-unlock-${studentId}-${lk.period_end}`,
            ] as unknown as string[],
          );
          hallTicketUnlocked = true;
        }

        // 6) Outbox: ATTENDANCE_LOCKED (AMENDMENT) event.
        await client.query(
          `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
           VALUES ('ATTENDANCE_LOCKED_AMENDMENT', $1::jsonb, 'PENDING', $2)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [
            JSON.stringify({ lockId: lk.id, studentId, periodsCredited, basis, newPct, hallTicketUnlocked }),
            `att-amend-${lk.id}-${studentId}-${Date.now()}`,
          ] as unknown as string[],
        );

        return { newPct, hallTicketUnlocked, threshold: th, present, total };
      },
      { currentUserId: auth.userId, currentRole: auth.role },
    );

    pgClient.release();
    return ok(result);
  } catch (err) {
    pgClient.release();
    console.error("[faculty/attendance/amend] error:", err);
    return fail("AMEND_FAILED", "Amendment transaction failed", 500);
  }
}


export const POST = withApiChain(implPost, {
  route: "/api/faculty/attendance/amend",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_att_amend", maxRequests: 60, windowMs: 60_000 },
});
