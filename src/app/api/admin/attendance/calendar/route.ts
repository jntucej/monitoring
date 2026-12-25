// GET /api/admin/attendance/calendar?month=&memberType=
// Monthly day-by-day rollup for the HeroUI attendance calendar.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import {
  loadAttendanceCalendar,
  parseMonthParam,
  type MemberType,
} from "@/server/services/attendance-unified";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const rawType = (sp.get("memberType") ?? "all").toLowerCase();
  const memberType: MemberType | "all" =
    rawType === "student" || rawType === "faculty" || rawType === "staff" || rawType === "security" || rawType === "worker"
      ? rawType
      : "all";
  const result = await loadAttendanceCalendar({
    month: parseMonthParam(sp),
    memberType,
  });
  return ok(result);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/attendance/calendar",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "supervisor"],
  rateLimit: { keyPrefix: "admin-attendance-calendar", maxRequests: 120 },
});

export const dynamic = "force-dynamic";
