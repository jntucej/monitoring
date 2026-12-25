// GET /api/admin/attendance/summary?date=&memberType=
// Dashboard totals for the attendance module overview.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import {
  loadAttendanceSummary,
  type MemberType,
} from "@/server/services/attendance-unified";
import type { AuthContext } from "@/lib/authContext";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const rawDate = sp.get("date") ?? "";
  const rawType = (sp.get("memberType") ?? "all").toLowerCase();
  const memberType: MemberType | "all" =
    rawType === "student" || rawType === "faculty" || rawType === "staff" || rawType === "security" || rawType === "worker"
      ? rawType
      : "all";
  const result = await loadAttendanceSummary({
    date: DATE_RE.test(rawDate) ? rawDate : undefined,
    memberType,
  });
  return ok(result);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/attendance/summary",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "supervisor"],
  rateLimit: { keyPrefix: "admin-attendance-summary", maxRequests: 120 },
});

export const dynamic = "force-dynamic";
