import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * M:1 department wiring — the HOD's effective department set.
 *
 * Resolves: `user_departments` junction (explicit chairing) UNION
 * `users.department_id` (home department, always in scope). A single HOD
 * can chair multiple departments; this endpoint returns all of them with
 * their names, so the dashboard can render a switcher and the API can
 * accept ?department=<code> to scope KPIs.
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  // Effective codes: home department (from users) + all junction rows.
  const home = auth.departmentId ? [auth.departmentId] : [];
  const junction = await query<{ department_id: string; is_primary: boolean }>(
    `SELECT department_id, is_primary FROM user_departments
      WHERE user_id = $1::uuid
      ORDER BY is_primary DESC, department_id`,
    [auth.userId]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { department_id: string; is_primary: boolean }[] }; });

  const codes = Array.from(new Set([...home, ...junction.rows.map((r) => r.department_id)]));
  if (codes.length === 0) {
    return ok({ departments: [], primary: null, requested: null });
  }

  const names = await query<{ code: string; name: string | null }>(
    `SELECT code, name FROM departments WHERE code = ANY($1::text[])`,
    [codes]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string | null }[] }; });
  const nameMap = new Map(names.rows.map((r) => [r.code, r.name ?? r.code]));

  // Requested department (from query string) — must be one of the HOD's.
  const requested = req.nextUrl.searchParams.get("department");
  const requestedValid = requested ? codes.includes(requested) : null;

  const primary = junction.rows.find((r) => r.is_primary)?.department_id ?? codes[0] ?? null;

  return ok({
    departments: codes.map((code) => ({
      code,
      name: nameMap.get(code) ?? code,
      isPrimary: code === primary,
      isHome: home.includes(code),
    })),
    primary,
    requested: requestedValid ? requested : null,
    requestedValid,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["hod", "admin", "sysadmin", "principal"],
});
