// GET /api/hod/preferences/channel
// Read-only: is the HOD alert channel enabled by admin? Any HOD/admin/sysadmin
// can read this so the HOD UI can show a "disabled at admin level" hint.
// Does NOT require admin role.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!["hod", "admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "HOD/admin only", 403);
  }
  const { rows } = await query<{ config: Record<string, unknown> }>(
    `SELECT config FROM public.facilities WHERE facility_code = 'CAMPUS' AND is_active LIMIT 1`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { config: Record<string, unknown> }[] }; });
  return ok({ enabled: rows[0]?.config?.hod_leave_alert_enabled === true });
}

export const GET = withApiChain(implGet, {
  route: "/api/hod/preferences/channel",
  auth: "user",
  requiredRole: ["hod", "admin", "sysadmin"],
});
