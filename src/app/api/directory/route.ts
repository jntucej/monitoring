// src/app/api/directory/route.ts
// GET /api/directory — searchable official contact directory
//
// Returns official institutional contact details only (official email,
// official phone/extension, office location, escalation contact). Personal
// contact data is NOT included. Authenticated institutional users only.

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
  const q = sp.get("q");
  const role = sp.get("role");

  // Official contact fields only. Personal fields are never selected.
  let sql = `
    SELECT
      u.id, u.name, u.role, u.status, u.email AS official_email,
      u.phone AS official_phone,
      u.department_id,
      e.designation,
      e.office_location,
      e.office_extension
    FROM users u
    LEFT JOIN employee_details e ON e.user_id = u.id
    WHERE u.status = 'ACTIVE'
  `;
  const params: unknown[] = [];
  const clauses: string[] = [];
  if (q) {
    params.push(`%${q}%`);
    clauses.push(`(u.name ILIKE $${params.length} OR u.role ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }
  if (role) {
    params.push(role);
    clauses.push(`u.role = $${params.length}`);
  }
  if (clauses.length) sql += ` AND ${clauses.join(" AND ")}`;
  sql += ` ORDER BY u.name LIMIT 200`;

  let dir: any[] = [];
  try {
    dir = params.length ? rows(await query(sql, params)) : rows(await query(sql));
  } catch (e: any) {
    if (e?.message?.includes("does not exist")) return ok({ directory: [] });
    throw e;
  }

  // Attach escalation contact (the person this role escalates to, if any)
  const escalationRole = "principal";
  let escalation: any[] = [];
  try {
    escalation = rows(await query(`SELECT id, name FROM users WHERE role = $1 AND status='ACTIVE' LIMIT 1`, [escalationRole]));
  } catch {
    escalation = [];
  }
  const escalationId = escalation[0]?.id ?? null;

  return ok({
    directory: dir.map((d) => ({
      userId: d.id,
      name: d.name,
      role: d.role,
      officialEmail: d.official_email,
      officialPhone: d.official_phone,
      office: d.office_location ?? null,
      department: d.designation ?? d.department_id ?? null,
      escalationContact: escalationId,
    })),
  });
}

export const GET = withAuthorization(handleGet);
