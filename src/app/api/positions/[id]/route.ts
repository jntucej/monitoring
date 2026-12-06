// src/app/api/positions/[id]/route.ts
// GET /api/positions/:id — single position with occupants and relationships

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";

function lastSegment(req: NextRequest): string {
  // The dynamic param is the final path segment: /api/x/[id] → the id.
  const parts = req.nextUrl.pathname.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function rows(result: Awaited<ReturnType<typeof query>>): any[] {
  return result.rows ?? [];
}

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const id = lastSegment(req);
  if (!id) return fail("VALIDATION_ERROR", "id is required.", 400);

  let pos: any;
  try {
    pos = rows(await query(
      `SELECT id, position_key, display_title, description,
              scope_type, scope_id, associated_roles, occupancy_policy, is_active
         FROM positions WHERE id = $1::uuid LIMIT 1`,
      [id],
    ))[0];
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return fail("NOT_FOUND", "Position service not yet migrated.", 404);
    throw e;
  }
  if (!pos) return fail("NOT_FOUND", "Position not found.", 404);

  let occupants: any[] = [];
  try {
    occupants = rows(await query(
      `SELECT pp.id, u.id AS user_id, u.name, u.email, pp.is_occupant,
              pp.effective_from, pp.effective_to, pp.notes
         FROM person_positions pp
         JOIN users u ON u.id = pp.user_id
        WHERE pp.position_id = $1::uuid
          AND pp.effective_from <= CURRENT_DATE
          AND (pp.effective_to IS NULL OR pp.effective_to > CURRENT_DATE)
        ORDER BY pp.effective_from DESC`,
      [id],
    ));
  } catch {}

  let outgoing: any[] = [];
  let incoming: any[] = [];
  try {
    outgoing = rows(await query(
      `SELECT hr.relationship, hr.target_type, hr.target_id, hr.status, hr.scope_type
         FROM hierarchy_relationships hr
        WHERE hr.source_type = 'position' AND hr.source_id = $1::uuid
          AND hr.status = 'active'
        ORDER BY hr.relationship`,
      [id],
    ));
    incoming = rows(await query(
      `SELECT hr.relationship, hr.source_type, hr.source_id, hr.status, hr.scope_type
         FROM hierarchy_relationships hr
        WHERE hr.target_type = 'position' AND hr.target_id = $1::uuid
          AND hr.status = 'active'
        ORDER BY hr.relationship`,
      [id],
    ));
  } catch {}

  return ok({
    position: pos,
    occupants,
    relationships: { outgoing, incoming },
  });
}

export const GET = withAuthorization(handleGet);
