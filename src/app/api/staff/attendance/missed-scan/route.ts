/**
 * src/app/api/staff/attendance/missed-scan/route.ts
 * POST /api/staff/attendance/missed-scan — staff submits a missed-scan
 * correction request with full audit trail.
 *
 * Creates a corrections request stored in attendance_disputes rather than
 * overwriting any historical punch record. The original movement_logs punch
 * is preserved intact.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const MissedScanBody = z.object({
  date: z.string().refine(
    (d) => /^\d{4}-\d{2}-\d{2}$/.test(d),
    { message: "Date must be YYYY-MM-DD (Asia/Kolkata)" }
  ),
  event_type: z.enum([
    "campus_entry",
    "campus_exit",
    "workplace_transfer",
    "shift_start",
    "shift_end",
  ]),
  claimed_time: z.string().datetime(),
  workplace: z.string().min(1).max(200).optional().nullable(),
  reason: z.string().min(1).max(1000),
  supporting_document_url: z.string().url().optional().nullable(),
  additional_explanation: z.string().max(2000).optional().nullable(),
});

export const dynamic = "force-dynamic";

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof MissedScanBody>; requestId: string }) => {
  const { auth, body } = ctx;

  // Prevent future-dated claims
  const nowKolkata = new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const claimedKolkata = new Date(
    new Date(body.claimed_time).toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  const now = new Date();
  if (claimedKolkata > now) {
    return fail(
      "FUTURE_DATE",
      "Claimed time cannot be in the future.",
      400
    );
  }

  // Prevent duplicate correction for same date+event_type+claimed_time.
  // ATT-03: stored in the dedicated staff_attendance_corrections table
  // (the old query read attendance_disputes, whose student-dispute DDL
  // has none of these columns — the flow could never execute).
  const existing = await query<{ id: string }>(
    `SELECT id FROM public.staff_attendance_corrections
      WHERE staff_id = $1 AND date = $2 AND event_type = $3
        AND claimed_time = $4
        AND status NOT IN ('rejected', 'cancelled')
      LIMIT 1`,
    [auth.userId, body.date, body.event_type, body.claimed_time]
  );
  if (existing.rows.length > 0) {
    return fail(
      "DUPLICATE_CORRECTION",
      "A correction request for this date, event type, and time already exists.",
      409
    );
  }

  const insertRes = await query<{ id: string }>(
    `INSERT INTO public.staff_attendance_corrections (
      staff_id, date, event_type, claimed_time, workplace, reason,
      supporting_document_url, additional_explanation, status,
      requested_by, requested_at
    ) VALUES (
      $1, $2, $3, $4::timestamptz, $5, $6, $7, $8, $9, $10, $11::timestamptz
    ) RETURNING id`,
    [
      auth.userId,
      body.date,
      body.event_type,
      body.claimed_time,
      body.workplace ?? null,
      body.reason,
      body.supporting_document_url ?? null,
      body.additional_explanation ?? null,
      "submitted",
      auth.userId,
      new Date().toISOString(),
    ]
  );

  // Audit-trail entry recording the submission (never overwrite history)
  await query(
    `INSERT INTO public.audit_logs (user_id, action, role, details, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      auth.userId,
      "SCAN_CORRECTED",
      auth.role,
      JSON.stringify({
        dispute_id: insertRes.rows[0].id,
        date: body.date,
        event_type: body.event_type,
        claimed_time: body.claimed_time,
      }),
      "127.0.0.1",
      "staff-attendance-api",
    ]
  ).catch(() => {});

  return ok({
    id: insertRes.rows[0].id,
    status: "submitted",
    requested_at: new Date().toISOString(),
    message:
      "Correction request submitted. It will be reviewed by your supervisor and will not alter any historical punch records.",
  });
}, {
  route: "/api/staff/attendance/missed-scan",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "missed_scan", maxRequests: 10 },
  bodySchema: MissedScanBody,
  csrf: true,
});
