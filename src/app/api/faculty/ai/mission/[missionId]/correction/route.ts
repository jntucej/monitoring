// src/app/api/faculty/ai/mission/[missionId]/correction/route.ts
// POST /api/faculty/ai/mission/:missionId/correction — faculty requests a
// revision to a prepared mission. Transitions the mission to NEEDS_CORRECTION
// so the AI re-prepares. Confirmation is never implied by this call.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { requestCorrection } from "@/lib/faculty/confirmation";

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const { auth } = ctx;

  // withApiChain does not forward route params; extract from the pathname
  // (…/mission/<missionId>/correction), matching the condonation route pattern.
  const missionId = req.nextUrl.pathname.split("/").filter(Boolean).slice(-2, -1)[0];

  if (!missionId) {
    return fail("VALIDATION_ERROR", "missionId is required", 400);
  }

  let body: { correction_note?: string } | null;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const correctionNote = body?.correction_note;
  if (!correctionNote || typeof correctionNote !== "string" || !correctionNote.trim()) {
    return fail("VALIDATION_ERROR", "correction_note is required", 400);
  }

  const result = await requestCorrection({
    auth,
    missionId,
    correctionNote: correctionNote.trim(),
  });

  if (!result.ok) {
    const status = result.reason === "UNAUTHORIZED_FACULTY" ? 403 : 400;
    return fail("CORRECTION_FAILED", result.reason ?? "Unknown correction error", status);
  }

  return ok({ ok: true, missionId });
}, {
  route: "/api/faculty/ai/mission/[missionId]/correction",
  auth: "user",
  requiredRole: ["faculty"],
  rateLimit: { keyPrefix: "faculty_ai_mission_correction", maxRequests: 20 },
});