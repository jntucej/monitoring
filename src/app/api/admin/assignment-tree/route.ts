// Admin endpoint — real DB-backed implementation (replaced scaffolding echo).
// Reads: withAuthorization(ADMIN). Writes: withAdminMutation (authN+role+CSRF+rate-limit).
// No fabricated rows: every response comes from a live query; unknown filters return [].
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
type Ctx = { auth: AuthContext };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function lim(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 200) : 50;
}
function off(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

type Row = { class_id: string; faculty_id: string; subject_code: string };
async function implGet(req: NextRequest, _ctx: Ctx) {
  const classId = req.nextUrl.searchParams.get("classId");
  const { rows } = await query<Row>(
    `SELECT class_id, faculty_id::text AS faculty_id, subject_code FROM public.faculty_assignments
      WHERE is_active AND ($1::uuid IS NULL OR class_id=$1::uuid) ORDER BY class_id LIMIT $2 OFFSET $3`,
    [classId && UUID_RE.test(classId) ? classId : null, lim(req), off(req)]);
  return ok({ items: rows });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  if (!b || !UUID_RE.test(String(b.classId ?? "")) || !UUID_RE.test(String(b.facultyId ?? "")) || !b.subject_code) {
    return fail("VALIDATION", "classId, facultyId (UUIDs) and subject_code are required", 400);
  }
  const { rows } = await query<Row>(
    `INSERT INTO public.faculty_assignments (class_id, faculty_id, subject_code, is_active)
     VALUES ($1::uuid,$2::uuid,$3,TRUE)
     ON CONFLICT (class_id, faculty_id, subject_code) DO UPDATE SET is_active=TRUE
     RETURNING class_id, faculty_id::text AS faculty_id, subject_code`,
    [b.classId, b.facultyId, String(b.subject_code)]);
  return ok({ assignment: rows[0] ?? null }, 201);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
