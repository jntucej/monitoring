// GET /api/admin/attendance/activity?memberId=&year=
// Historical heatmap: per-member or campus-wide daily attendance rates.
// Feeds the React Activity Calendar "Activity" view.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import {
  loadAttendanceActivity,
  parseYearParam,
  parseUuidParam,
} from "@/server/services/attendance-unified";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const result = await loadAttendanceActivity({
    memberId: parseUuidParam(sp, "memberId"),
    year: parseYearParam(sp),
  });
  return ok(result);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/attendance/activity",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "supervisor"],
  rateLimit: { keyPrefix: "admin-attendance-activity", maxRequests: 120 },
});

export const dynamic = "force-dynamic";
