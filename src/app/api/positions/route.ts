// src/app/api/positions/route.ts
// GET /api/positions — list active positions with current occupants
// GET /api/positions?scope_type=department&scope_id=cse — filter by scope

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const sp = req.nextUrl.searchParams;
  const scopeType = sp.get("scope_type");
  const scopeId = sp.get("scope_id");

  let sql = `
    SELECT
      p.id,
      p.position_key,
      p.display_title,
      p.description,
      p.scope_type,
      p.scope_id,
      p.associated_roles,
      p.occupancy_policy,
      p.is_active,
      (SELECT u.name FROM person_positions pp
        JOIN users u ON u.id = pp.user_id
       WHERE pp.position_id = p.id AND pp.is_occupant
         AND pp.effective_from <= CURRENT_DATE
         AND (pp.effective_to IS NULL OR pp.effective_to > CURRENT_DATE)
         ORDER BY pp.effective_from DESC LIMIT 1) AS occupant_name,
      (SELECT u.id FROM person_positions pp
        JOIN users u ON u.id = pp.user_id
       WHERE pp.position_id = p.id AND pp.is_occupant
         AND pp.effective_from <= CURRENT_DATE
         AND (pp.effective_to IS NULL OR pp.effective_to > CURRENT_DATE)
         ORDER BY pp.effective_from DESC LIMIT 1) AS occupant_id
    FROM positions p
    WHERE p.is_active = true
  `;
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (scopeType) { params.push(scopeType); clauses.push(`p.scope_type = $${params.length}`); }
  if (scopeId)   { params.push(scopeId);   clauses.push(`p.scope_id   = $${params.length}`); }
  if (clauses.length) sql += ` AND ${clauses.join(" AND ")}`;
  sql += ` ORDER BY p.position_key`;

  let rows: any[] = [];
  try {
    const result = params.length
      ? await query(sql, params)
      : await query(sql);
    rows = result.rows ?? [];
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return ok({ positions: [] });
    throw e;
  }

  return ok({ positions: rows });
}

export const GET = withAuthorization(handleGet);
