// src/app/api/hierarchy/relationships/route.ts
// POST /api/hierarchy/relationships — create a relationship (admin/sysadmin only)

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

const VALID_TYPES = [
  "reports_to", "supervises", "delegates_to", "escalates_to",
  "coordinates_with", "collaborates_with", "acts_on_behalf_of", "associated_with",
] as const;

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  if (!["admin", "sysadmin"].includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "Requires admin or sysadmin.", 403);
  }

  const body = await req.json().catch(() => ({}));
  const {
    sourceType, sourceId,
    targetType, targetId,
    relationship,
    scopeType = "institutional",
    scopeId = null,
    effectiveFrom, effectiveTo = null,
    description,
  } = body;

  if (!sourceType || !sourceId || !targetType || !targetId) {
    return fail("VALIDATION_ERROR", "sourceType, sourceId, targetType, targetId are required.", 400);
  }
  if (!VALID_TYPES.includes(relationship as typeof VALID_TYPES[number])) {
    return fail("VALIDATION_ERROR", `Invalid relationship type: ${relationship}`, 400);
  }
  if (sourceType === targetType && sourceId === targetId) {
    return fail("VALIDATION_ERROR", "Source and target must be different entities.", 400);
  }

  try {
    await query(
      `INSERT INTO hierarchy_relationships
         (source_type, source_id, target_type, target_id, relationship,
          scope_type, scope_id, effective_from, effective_to, description,
          status, created_by)
       VALUES ($1, $2::uuid, $3, $4::uuid, $5, $6, $7,
               COALESCE($8::date, CURRENT_DATE), $9, $10, 'active', $11::uuid)`,
      [
        sourceType, sourceId,
        targetType, targetId,
        relationship,
        scopeType, scopeId,
        effectiveFrom, effectiveTo,
        description,
        ctx.auth.userId,
      ],
    );
  } catch (e: any) {
    if (e?.code === "23503") return fail("VALIDATION_ERROR", "Referenced entity does not exist.", 400);
    if (e?.message?.includes("does not exist")) return fail("NOT_FOUND", "Hierarchy service not yet migrated.", 503);
    throw e;
  }

  await addAudit({
    action: "hierarchy.relationship.create",
    userId: ctx.auth.userId,
    role: ctx.auth.role,
    details: { sourceType, sourceId, targetType, targetId, relationship },
  });

  return ok({ created: true }, 201);
}

export const POST = withMutationGuard(handlePost);
