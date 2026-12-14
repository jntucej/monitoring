// src/app/api/positions/[id]/occupants/route.ts
// POST /api/positions/:id/occupants — assign a person to a position
// (admin/sysadmin only). Also supports removing via effective_to.

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

function lastSegment(req: NextRequest): string {
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  // /api/positions/<id>/occupants → the id is the 2nd-to-last segment
  return parts[parts.length - 2] ?? "";
}

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  if (!["admin", "sysadmin"].includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "Requires admin or sysadmin.", 403);
  }

  const positionId = lastSegment(req);
  if (!positionId) return fail("VALIDATION_ERROR", "position id is required.", 400);

  const body = await req.json().catch(() => ({}));
  const { userId, isOccupant = true, effectiveFrom, effectiveTo = null, notes = null } = body;
  if (!userId) return fail("VALIDATION_ERROR", "userId is required.", 400);

  try {
    await query(
      `INSERT INTO person_positions
         (user_id, position_id, is_occupant, effective_from, effective_to, notes)
       VALUES ($1::uuid, $2::uuid, $3, COALESCE($4::date, CURRENT_DATE), $5, $6)
       ON CONFLICT (user_id, position_id, effective_from) DO UPDATE
         SET is_occupant = EXCLUDED.is_occupant, effective_to = EXCLUDED.effective_to, notes = EXCLUDED.notes`,
      [userId, positionId, isOccupant, effectiveFrom, effectiveTo, notes],
    );
  } catch (e: any) {
    if (e?.code === "23503") return fail("VALIDATION_ERROR", "Referenced user or position does not exist.", 400);
    if (e?.message?.includes("does not exist")) return fail("NOT_FOUND", "Position service not yet migrated.", 503);
    throw e;
  }

  await addAudit({
    action: "position.occupant.assign",
    userId: ctx.auth.userId,
    role: ctx.auth.role,
    details: { positionId, userId, isOccupant, effectiveFrom, effectiveTo },
  });

  return ok({ assigned: true }, 201);
}

export const POST = withMutationGuard(handlePost);
