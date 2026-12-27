// GET /api/faculty/ai/mission/:missionId — faculty-scoped mission detail.
// Returns the authoritative change-set version/hash and stored proposal so the
// floating agent can render an exact confirmation card.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { getFacultyMission } from "@/lib/faculty/mission";
import { getChangeSetById } from "@/lib/faculty/changeset";

export const GET = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;
  const missionId = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];

  if (!missionId) {
    return fail("VALIDATION_ERROR", "missionId is required", 400);
  }

  const mission = await getFacultyMission({ missionId, auth });
  if (!mission) {
    return fail("NOT_FOUND", "Mission not found", 404);
  }

  if (!mission.changeSetId) {
    return fail("NO_CHANGE_SET", "Mission has no prepared change-set", 409);
  }

  const changeSet = await getChangeSetById({ changeSetId: mission.changeSetId });
  if (!changeSet) {
    return fail("CHANGE_SET_NOT_FOUND", "Linked change-set not found", 404);
  }

  return ok({
    mission,
    changeSet: {
      id: changeSet.id,
      version: changeSet.version,
      changeHash: changeSet.changeHash,
      changes: changeSet.changes,
      confirmed: changeSet.confirmed,
      confirmedAt: changeSet.confirmedAt,
    },
  });
}, {
  route: "/api/faculty/ai/mission/[missionId]",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_mission_detail", maxRequests: 60 },
});