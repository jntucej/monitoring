// src/app/api/hierarchy/relationships/[id]/route.ts
// PATCH /api/hierarchy/relationships/:id — update status/dates (admin/sysadmin only)

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

function lastSegment(req: NextRequest): string {
  // The dynamic param is the final path segment: /api/x/[id] → the id.
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

async function handlePatch(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  if (!["admin", "sysadmin"].includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "Requires admin or sysadmin.", 403);
  }

  const id = lastSegment(req);
  if (!id) return fail("VALIDATION_ERROR", "id is required.", 400);

  const body = await req.json().catch(() => ({}));
  const updatable: Record<string, unknown> = {};
  if (body.status) updatable.status = body.status;
  if (body.effectiveTo !== undefined) updatable.effective_to = body.effectiveTo;
  if (body.description !== undefined) updatable.description = body.description;

  if (Object.keys(updatable).length === 0) {
    return fail("VALIDATION_ERROR", "No updatable fields provided.", 400);
  }

  const setClause = Object.keys(updatable).map((k, i) => `${k} = $${i + 1}`).join(", ");
  const values = [...Object.values(updatable), id];

  try {
    await query(
      `UPDATE hierarchy_relationships SET ${setClause} WHERE id = $${values.length}::uuid`,
      values,
    );
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return fail("NOT_FOUND", "Relationship not found or service not migrated.", 404);
    throw e;
  }

  await addAudit({
    action: "hierarchy.relationship.update",
    userId: ctx.auth.userId,
    role: ctx.auth.role,
    details: { id, ...updatable },
  });

  return ok({ updated: true });
}

export const PATCH = withMutationGuard(handlePatch);

// ── DELETE /api/hierarchy/relationships/:id — hard-remove (admin/sysadmin) ──
async function handleDelete(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  if (!["admin", "sysadmin"].includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "Requires admin or sysadmin.", 403);
  }
  const id = lastSegment(req);
  if (!id) return fail("VALIDATION_ERROR", "id is required.", 400);
  try {
    await query(`DELETE FROM hierarchy_relationships WHERE id = $1::uuid`, [id]);
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return fail("NOT_FOUND", "Relationship not found or service not migrated.", 404);
    throw e;
  }
  await addAudit({
    action: "hierarchy.relationship.delete",
    userId: ctx.auth.userId,
    role: ctx.auth.role,
    details: { id },
  });
  return ok({ deleted: true });
}

export const DELETE = withMutationGuard(handleDelete);
