import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { processStaffConfirmation } from "@/lib/staff/confirmation";
import { getChangeSetById } from "@/lib/staff/changeset";
import { getStaffMission } from "@/lib/staff/mission";
import type { AuthContext } from "@/lib/authContext";

interface ConfirmBody {
  mission_id: string;
  change_set_id: string;
  change_set_version: number;
  change_hash: string;
}

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const auth = ctx.auth;
  let body: ConfirmBody | null;
  try { body = await req.json(); } catch { return fail("INVALID_BODY", "Request body must be valid JSON", 400); }

  if (!body?.mission_id || !body?.change_set_id || typeof body.change_set_version !== "number" || !body?.change_hash) {
    return fail("VALIDATION_ERROR", "mission_id, change_set_id, change_set_version, change_hash are required", 400);
  }

  const mission = await getStaffMission({ missionId: body.mission_id, auth });
  if (!mission) return fail("NOT_FOUND", "Mission not found", 404);

  const changeSet = await getChangeSetById({ changeSetId: body.change_set_id });
  if (!changeSet || changeSet.missionId !== body.mission_id) {
    return fail("NOT_FOUND", "Change set not found", 404);
  }
  if (changeSet.version !== body.change_set_version || changeSet.changeHash !== body.change_hash) {
    return fail("HASH_MISMATCH", "Change set version or hash mismatch", 409);
  }

  const result = await processStaffConfirmation({
    auth,
    request: {
      missionId: body.mission_id,
      changeSetId: body.change_set_id,
      changeSetVersion: body.change_set_version,
      changeHash: body.change_hash,
      staffId: auth.userId,
      staffName: null,
    },
  });

  if (!result.ok) return fail("CONFIRMATION_FAILED", result.reason ?? "Confirmation failed", 400);

  return ok({ confirmed: true, missionId: body.mission_id, changeSetVersion: result.changeSetVersion });
}, {
  route: "/api/staff/ai/confirm",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-confirm", maxRequests: 30 },
});