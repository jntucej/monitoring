// src/app/api/faculty/ai/confirm/route.ts
// POST /api/faculty/ai/confirm — faculty confirms a change-set.
//
// Confirmation binds to an immutable change-set version + hash. A notification
// being opened is NOT confirmation. An ordinary chat instruction is NOT
// authorization. The change-set hash must match exactly.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { processFacultyConfirmation } from "@/lib/faculty/confirmation";
import { getChangeSetById } from "@/lib/faculty/changeset";
import { getFacultyMission } from "@/lib/faculty/mission";
import type { AuthContext } from "@/lib/authContext";

interface ConfirmBody {
  mission_id: string;
  change_set_id: string;
  change_set_version: number;
  change_hash: string;
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
) {
  let body: ConfirmBody | null;

  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  if (
    !body?.mission_id ||
    !body?.change_set_id ||
    typeof body.change_set_version !== "number" ||
    !body?.change_hash
  ) {
    return fail(
      "VALIDATION_ERROR",
      "mission_id, change_set_id, change_set_version, change_hash are required",
      400,
    );
  }

  const mission = await getFacultyMission({
    missionId: body.mission_id,
    auth,
  });
  if (!mission) {
    return fail("NOT_FOUND", "Mission not found", 404);
  }

  const changeSet = await getChangeSetById({
    changeSetId: body.change_set_id,
  });
  if (!changeSet || changeSet.missionId !== body.mission_id) {
    return fail("CHANGE_SET_MISMATCH", "Change-set does not belong to this mission", 400);
  }
  if (changeSet.version !== body.change_set_version) {
    return fail("STALE_CHANGE_SET_VERSION", "Change-set version does not match", 409);
  }

  const result = await processFacultyConfirmation({
    auth,
    request: {
      missionId: body.mission_id,
      changeSetId: body.change_set_id,
      changeSetVersion: changeSet.version,
      changeHash: body.change_hash,
      facultyId: auth.userId,
      facultyName: null, // resolved in confirmation layer
      ipAddress: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined,
      userAgent: req.headers.get("user-agent") || undefined,
    },
  });

  if (!result.ok) {
    const status = result.reason === "UNAUTHORIZED_FACULTY" ? 403 : 400;
    return fail("CONFIRMATION_FAILED", result.reason ?? "Unknown confirmation error", status);
  }

  return ok({
    ok: true,
    missionId: body.mission_id,
    changeSetId: body.change_set_id,
    changeSetVersion: result.changeSetVersion,
    confirmedAt: result.payload?.confirmedAt,
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/ai/confirm",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_confirm", maxRequests: 20 },
});
