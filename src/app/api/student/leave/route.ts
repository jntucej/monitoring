/**
 * GET /api/student/leave
 *
 * Self-scoped leave & absence history for the student.
 *
 * Combines three real sources:
 *   1. leave_requests — hostel leave chain (warden → parent → gate)
 *   2. attendance_condonations — HOD/CAC condonation applications
 *   3. attendance_disputes — open and resolved disputes
 *
 * Query params:
 *   limit   — max rows per list (default 20, max 100)
 *   since   — ISO date lower bound (default: 90 days ago)
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

const REASON_TYPES = new Set(["MEDICAL", "HOME", "PERSONAL", "INSTITUTIONAL", "EMERGENCY", "OTHER"]);

interface LeaveRow {
  id: string;
  hostel_block: string | null;
  from_ts: string;
  to_ts: string;
  reason: string;
  reason_type: string | null;
  status: string;
  gate_issued_at: string | null;
  expires_at: string | null;
  created_at: string;
}

interface CondonationRow {
  id: string;
  grounds_category: string;
  academic_year: string;
  semester: number;
  aggregate_pct: string;
  status: string;
  fee_cleared: boolean;
  absence_from: string;
  absence_to: string;
  created_at: string;
}

interface DisputeRow {
  id: string;
  date: string;
  reason: string;
  status: string;
  resolution: string | null;
  created_at: string;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") ?? "20", 10)));
  const since = sp.get("since");

  const uid = auth.userId;

  const [leaves, condonations, disputes] = await Promise.all([
    query<LeaveRow>(
      `SELECT id::text, hostel_block,
              to_char(from_ts, 'YYYY-MM-DD HH24:MI') AS from_ts,
              to_char(to_ts,   'YYYY-MM-DD HH24:MI') AS to_ts,
              reason, reason_type, status,
              to_char(gate_issued_at, 'YYYY-MM-DD HH24:MI') AS gate_issued_at,
              to_char(expires_at,     'YYYY-MM-DD HH24:MI') AS expires_at,
              to_char(created_at,     'YYYY-MM-DD HH24:MI') AS created_at
         FROM public.leave_requests
        WHERE student_id = $1::uuid${since ? `\n          AND to_ts >= $2::timestamptz` : ``}
        ORDER BY created_at DESC
        LIMIT $${since ? "3" : "1"}`,
      since ? [uid, since] : [uid],
    ),
    query<CondonationRow>(
      `SELECT id::text, grounds_category, academic_year, semester,
              aggregate_pct::text AS aggregate_pct, status, fee_cleared,
              to_char(absence_from, 'YYYY-MM-DD') AS absence_from,
              to_char(absence_to,   'YYYY-MM-DD') AS absence_to,
              to_char(created_at,   'YYYY-MM-DD HH24:MI') AS created_at
         FROM public.attendance_condonations
        WHERE student_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT $2`,
      [uid, limit],
    ),
    query<DisputeRow>(
      `SELECT id::text, to_char(date, 'YYYY-MM-DD') AS date, reason, status,
              resolution,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at
         FROM public.attendance_disputes
        WHERE person_id = $1::uuid
        ORDER BY created_at DESC
        LIMIT $2`,
      [uid, limit],
    ),
  ]);

  return ok({
    leave: {
      total: leaves.rows.length,
      active: leaves.rows.filter((r) =>
        ["WARDEN_APPROVED", "PARENT_ACKNOWLEDGED", "GATE_ISSUED"].includes(r.status)
      ).length,
      items: leaves.rows.map((r) => ({
        id: r.id,
        hostelBlock: r.hostel_block,
        from: r.from_ts,
        to: r.to_ts,
        reason: r.reason,
        reasonType: r.reason_type,
        status: r.status,
        gateIssuedAt: r.gate_issued_at,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      })),
    },
    condonations: condonations.rows.map((r) => ({
      id: r.id,
      grounds: r.grounds_category,
      academicYear: r.academic_year,
      semester: r.semester,
      submittedPct: Number(r.aggregate_pct),
      status: r.status,
      feeCleared: r.fee_cleared,
      absenceFrom: r.absence_from,
      absenceTo: r.absence_to,
      createdAt: r.created_at,
    })),
    disputes: {
      open: disputes.rows.filter((r) => r.status === "OPEN").length,
      items: disputes.rows.map((r) => ({
        id: r.id,
        date: r.date,
        reason: r.reason,
        status: r.status,
        resolution: r.resolution,
        createdAt: r.created_at,
      })),
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/leave",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-leave-get", maxRequests: 30, windowMs: 60_000 },
});

/**
 * POST /api/student/leave — submit a new hostel leave request.
 *
 * Body:
 *   hostelBlock    string (optional) — entity_code of the student's hostel block
 *   fromTs         ISO timestamptz — leave start
 *   toTs           ISO timestamptz — leave end (must be > fromTs)
 *   reason         string (>= 5 chars)
 *   reasonType     "MEDICAL" | "HOME" | "PERSONAL" | "INSTITUTIONAL" | "EMERGENCY" | "OTHER"
 *
 * Creates a DRAFT row in leave_requests. The warden → parent → gate chain
 * is driven by the /api/cron/leave-chain job (30-min cadence).
 */
async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  if (!body) return fail("VALIDATION", "JSON body required", 400);

  const fromTs = String(body.fromTs ?? "").trim();
  const toTs = String(body.toTs ?? "").trim();
  const reason = String(body.reason ?? "").trim();
  const reasonType = String(body.reasonType ?? "PERSONAL").toUpperCase();
  const hostelBlock = String(body.hostelBlock ?? "").trim() || null;

  if (!fromTs || !toTs) return fail("VALIDATION", "fromTs and toTs are required", 400);
  if (new Date(toTs).getTime() <= new Date(fromTs).getTime()) {
    return fail("VALIDATION", "toTs must be after fromTs", 400);
  }
  if (reason.length < 5) return fail("VALIDATION", "reason must be at least 5 characters", 400);
  if (!REASON_TYPES.has(reasonType)) {
    return fail("VALIDATION", `reasonType must be one of: ${[...REASON_TYPES].join(", ")}`, 400);
  }

  const { rows } = await query<{ id: string; status: string }>(
    `INSERT INTO public.leave_requests
       (student_id, hostel_block, from_ts, to_ts, reason, reason_type, status)
     VALUES ($1::uuid, $2, $3::timestamptz, $4::timestamptz, $5, $6, 'DRAFT')
     RETURNING id::text, status`,
    [auth.userId, hostelBlock, fromTs, toTs, reason, reasonType],
  );

  return ok({
    id: rows[0]?.id ?? null,
    status: "DRAFT",
    note: "Leave request submitted. It will be routed to your warden for approval.",
  });
}

export const POST = withMutationGuard(implPost, {
  requiredRole: ["student"],
  rateLimit: { maxRequests: 5, windowMs: 60_000 },
});
