// GET/POST /api/hod/preferences
// Per-HOD alert preferences (absence-with-leave opt-in).
//
// The HOD only receives absence.leave_covered in-app alerts when BOTH:
//   (a) the admin channel gate facilities[CAMPUS].config.hod_leave_alert_enabled
//       is true, AND
//   (b) their hod_alert_prefs row has leave_alerts = true (opt-in, default off).
//
// Absence of a row = opted out. POST upserts the HOD's own row.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface PrefRow {
  user_id: string;
  leave_alerts: boolean;
  updated_at: string;
}

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD/admin only", 403);
  }
  const { rows } = await query<PrefRow>(
    `SELECT user_id::text, leave_alerts, updated_at::text FROM public.hod_alert_prefs
      WHERE user_id = $1::uuid LIMIT 1`,
    [auth.userId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as PrefRow[] }; });
  const row = rows[0];
  return ok({
    leaveAlerts: row?.leave_alerts ?? false,
    updatedAt: row?.updated_at ?? null,
  });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (auth.role !== "hod" && !["admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD (or admin) may update their own alert prefs", 403);
  }
  const body = (await req.json().catch(() => null)) as { leaveAlerts?: boolean } | null;
  if (typeof body?.leaveAlerts !== "boolean") {
    return fail("VALIDATION", "leaveAlerts (boolean) required", 400);
  }
  await query(
    `INSERT INTO public.hod_alert_prefs (user_id, role, leave_alerts, updated_at)
     VALUES ($1::uuid, $2, $3, NOW())
     ON CONFLICT (user_id) DO UPDATE SET leave_alerts = EXCLUDED.leave_alerts, updated_at = NOW()`,
    [auth.userId, auth.role, body.leaveAlerts],
  );
  await logAuditEvent({
    action: "HOD_ALERT_PREF_UPDATED",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: { leaveAlerts: body.leaveAlerts },
  });
  return ok({ leaveAlerts: body.leaveAlerts });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/preferences",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
});
export const POST = withApiChain(implPost, {
  route: "/api/hod/preferences",
  auth: "user",
  csrf: true,
});
