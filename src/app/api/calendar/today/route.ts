// GET /api/calendar/today — returns whether today is a holiday or working day.
// Auth: any authenticated user. Read-only.
//
// Checks (in order):
//   1. schedule_exceptions with override_mode='holiday' (campus scope)
//   2. location_holidays table (legacy)
//   3. academic_calendar events with event_type='HOLIDAY' effective on today
// Fallback: working_day.

import { NextRequest } from "next/server";
import { verifyAccessToken, type AuthTokenClaims } from "@/lib/auth-token";
import { query } from "@/lib/postgres";

function extractToken(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization") ?? "";
  return authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
}

export async function GET(req: NextRequest) {
  const token = extractToken(req);
  if (!token) return Response.json({ success: false, error: "Unauthorized" }, { status: 401 });
  const claims: AuthTokenClaims | null = await verifyAccessToken(token);
  if (!claims?.id) return Response.json({ success: false, error: "Invalid token" }, { status: 401 });

  const todayStr = new Date().toISOString().split("T")[0];
  const now = new Date();

  let status: "holiday" | "working_day" = "working_day";
  let reason: string | null = null;

  // 1. schedule_exceptions (canonical)
  try {
    const { rows } = await query<{ reason: string }>(
      `SELECT reason FROM public.schedule_exceptions
       WHERE exception_date = $1::date
         AND override_mode = 'holiday'
         AND target_type = 'campus'
       LIMIT 1`,
      [todayStr],
    );
    if (rows.length > 0) {
      status = "holiday";
      reason = rows[0].reason;
    }
  } catch {
    // table doesn't exist yet — fall through
  }

  // 2. location_holidays (legacy)
  if (status === "working_day") {
    try {
      const { rows } = await query<{ name: string }>(
        `SELECT name FROM public.location_holidays WHERE date = $1::date LIMIT 1`,
        [todayStr],
      );
      if (rows.length > 0) {
        status = "holiday";
        reason = rows[0].name;
      }
    } catch {
      // table doesn't exist yet — fall through
    }
  }

  // 3. academic_calendar events (HOLIDAY effective today)
  if (status === "working_day") {
    try {
      const { rows } = await query<{ metadata: { name?: string; reason?: string } | null }>(
        `SELECT metadata FROM public.academic_calendar
         WHERE event_type = 'HOLIDAY'
           AND effective_at::date = $1::date
         LIMIT 1`,
        [todayStr],
      );
      if (rows.length > 0) {
        status = "holiday";
        reason = rows[0].metadata?.name ?? rows[0].metadata?.reason ?? "Holiday";
      }
    } catch {
      // table doesn't exist yet — fall through
    }
  }

  // Calendar phase from facilities config
  let phase: string | null = null;
  try {
    const { rows } = await query<{ phase: string | null }>(
      `SELECT config->>'academic_calendar_phase' AS phase
       FROM public.facilities
       WHERE type = 'CAMPUS'
       LIMIT 1`,
    );
    if (rows[0]?.phase) phase = rows[0].phase;
  } catch {
    // facilities table may not have config — fall through
  }

  return Response.json({
    success: true,
    date: todayStr,
    status,
    reason,
    phase,
    isHoliday: status === "holiday",
    isWorkingDay: status === "working_day",
  });
}