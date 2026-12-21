// /api/admin/hod-alerts
// GET — read the HOD absence-with-leave alert toggle.
// POST — flip the toggle (admin/sysadmin only).
//
// The toggle is stored at facilities[CAMPUS].config.hod_leave_alert_enabled
// (migration 20271230000017). OFF by default so the HOD is not spammed
// unless they opt in.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<{ config: Record<string, unknown> }>(
    `SELECT config FROM public.facilities WHERE facility_code = 'CAMPUS' AND is_active LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { config: Record<string, unknown> }[] }; });
  const enabled = rows[0]?.config?.hod_leave_alert_enabled === true;
  return ok({ enabled });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!["admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "admin/sysadmin only", 403);
  }
  const body = (await req.json().catch(() => null)) as { enabled?: boolean } | null;
  if (typeof body?.enabled !== "boolean") {
    return fail("VALIDATION", "enabled (boolean) required", 400);
  }
  await query(
    `UPDATE public.facilities
        SET config = jsonb_build_object('hod_leave_alert_enabled', $1::bool)
      WHERE facility_code = 'CAMPUS' AND is_active`,
    [body.enabled],
  );
  await logAuditEvent({
    action: "HOD_LEAVE_ALERT_TOGGLED",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: { enabled: body.enabled },
  });
  return ok({ enabled: body.enabled });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/hod-alerts",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
export const POST = withApiChain(implPost, {
  route: "/api/admin/hod-alerts",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  csrf: true,
});
