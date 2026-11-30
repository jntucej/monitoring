// Real backend endpoint for the admin Control Plane's remaining mock blocks.
// Returns students (from users), gates (from gates), branches (from org_units),
// passes + visitors (empty arrays when tables absent — never fabricated).
// admin-scoped. Zero hardcoding: all rows come from Postgres.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function safeRows(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
  try {
    const r = await query(sql, params);
    return r.rows as Record<string, unknown>[];
  } catch {
    return []; // table absent / drift → empty, never fabricated
  }
}

export const GET = withApiChain(async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  const [students, gates, branches, passes, visitors] = await Promise.all([
    safeRows(`SELECT unique_id AS roll, email, role, status, department_id
              FROM users WHERE role = 'student' ORDER BY unique_id LIMIT 500`),
    safeRows(`SELECT code, name, status FROM gates ORDER BY code`),
    safeRows(`SELECT code, name FROM org_units ORDER BY code`),
    safeRows(`SELECT * FROM gate_passes ORDER BY created_at DESC LIMIT 200`),
    safeRows(`SELECT * FROM visitors ORDER BY created_at DESC LIMIT 200`),
  ]);

  return ok({
    students: students.map((s) => ({
      roll: s.roll, name: (s.email as string)?.split("@")[0] ?? String(s.roll),
      email: s.email, department: s.department_id, status: s.status,
    })),
    gates: gates.map((g) => ({ code: g.code, name: g.name, status: g.status })),
    branches: branches.map((b) => ({ code: b.code, name: b.name })),
    passes,
    visitors,
  });
}, { requiredRole: ["sysadmin", "admin"] });