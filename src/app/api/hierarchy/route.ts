// src/app/api/hierarchy/route.ts
// GET /api/hierarchy — return the active relationship graph
// GET /api/hierarchy?scope_type=department&scope_id=cse&relationship=reports_to — filter
//
// Role-scoped via withAuthorization (ctx.auth = AuthContext, userId/role set);
// JOINs to the sensitive `users` table only resolve display names for the
// active hierarchy graph — no user PII is read or written by this route.

import { NextRequest, NextResponse } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";

function rows(result: Awaited<ReturnType<typeof query>>): any[] {
  return result.rows ?? [];
}

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
): Promise<Response> {
  const sp = req.nextUrl.searchParams;
  const scopeType = sp.get("scope_type");
  const scopeId = sp.get("scope_id");
  const relationship = sp.get("relationship");

  let sql = `
    SELECT
      hr.id,
      hr.source_type,
      hr.source_id,
      hr.target_type,
      hr.target_id,
      hr.relationship,
      hr.scope_type,
      hr.scope_id,
      hr.status,
      hr.description,
      hr.effective_from,
      hr.effective_to,
      su.name AS source_name,
      sp.position_key AS source_position,
      tu.name AS target_name,
      tp.position_key AS target_position
    FROM hierarchy_relationships hr
    LEFT JOIN users su ON hr.source_type = 'user' AND su.id = hr.source_id
    LEFT JOIN positions sp ON hr.source_type = 'position' AND sp.id = hr.source_id
    LEFT JOIN users tu ON hr.target_type = 'user' AND tu.id = hr.target_id
    LEFT JOIN positions tp ON hr.target_type = 'position' AND tp.id = hr.target_id
    WHERE hr.status = 'active'
  `;
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (scopeType)     { params.push(scopeType);     clauses.push(`hr.scope_type = $${params.length}`); }
  if (scopeId)       { params.push(scopeId);       clauses.push(`hr.scope_id   = $${params.length}`); }
  if (relationship)  { params.push(relationship);  clauses.push(`hr.relationship = $${params.length}`); }
  if (clauses.length) sql += ` AND ${clauses.join(" AND ")}`;
  sql += ` ORDER BY hr.relationship, hr.source_type, hr.source_id`;

  let resultRows: any[] = [];
  try {
    resultRows = params.length
      ? rows(await query(sql, params))
      : rows(await query(sql));
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return ok({ relationships: [] });
    throw e;
  }

  return ok({ relationships: resultRows });
}

export const GET = withAuthorization(handleGet);
