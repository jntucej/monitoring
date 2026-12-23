// GET /api/admin/attendance/roster?date=&memberType=&category=&search=&status=&department=&page=&limit=
// Daily roster: members against the selected date, filterable + paginated.
// This is the TanStack-Table data source for the roster view.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import {
  loadAttendanceRoster,
  parseRosterQuery,
} from "@/server/services/attendance-unified";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const q = parseRosterQuery(req.nextUrl.searchParams);
  const result = await loadAttendanceRoster(q);
  return ok(result);
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/attendance/roster",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "supervisor"],
  rateLimit: { keyPrefix: "admin-attendance-roster", maxRequests: 120 },
});

export const dynamic = "force-dynamic";
