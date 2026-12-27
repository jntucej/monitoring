import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { getStaffMission } from "@/lib/staff/mission";
import type { AuthContext } from "@/lib/authContext";

export const GET = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const auth = ctx.auth;
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const missionId = segments[segments.length - 1] ?? "";
  if (!missionId) return fail("MISSING_ID", "missionId required", 400);

  const mission = await getStaffMission({ missionId, auth });
  if (!mission) return fail("NOT_FOUND", "Mission not found", 404);
  return ok({ mission });
}, {
  route: "/api/staff/ai/mission/[missionId]",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
});