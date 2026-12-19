// Admin endpoint — real DB-backed implementation (replaced scaffolding echo).
// Reads: withAuthorization(ADMIN). Writes: withAdminMutation (authN+role+CSRF+rate-limit).
// No fabricated rows: every response comes from a live query; unknown filters return [].
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { ensureGuardianLink } from "@/lib/db";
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

async function implGet(_req: NextRequest, _ctx: Ctx) {
  const { rows } = await query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM public.users WHERE role='student'`);
  return ok({ students: rows[0]?.n ?? 0, note: "POST {rows:[{roll,name,email}]} to bulk-create students (users + student_details). Full CSV pipeline: /api/admin/users/bulk." });
}
async function implPost(req: NextRequest, _ctx: Ctx) {
  const b = await req.json().catch(() => null);
  const rowsIn = Array.isArray(b?.rows) ? b.rows : null;
  if (!rowsIn || !rowsIn.length) return fail("VALIDATION", "rows:[{roll,name,email}] is required", 400);
  let created = 0; const errors: string[] = [];
  for (const r of rowsIn) {
    if (!r.roll || !r.name || !r.email) { errors.push(`missing fields: ${JSON.stringify(r)}`); continue; }
    try {
      const { rows } = await query<{ id: string }>(
        `INSERT INTO public.users (id, unique_id, name, role, email, status) VALUES (gen_random_uuid(),$1,$2,'student',$3,'ACTIVE')
         ON CONFLICT (email) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [String(r.roll), String(r.name), String(r.email)]);
      const uid = rows[0]?.id;
      if (uid) {
        const gEmail = r.parent_email || r.guardian_email || null;
        const gPhone = r.parent_mobile || r.guardian_mobile || null;
        const existing = await query<{ guardian_id: string | null }>(
          `SELECT guardian_id FROM public.student_details WHERE user_id=$1::uuid`, [uid]);
        if (!existing.rows[0]?.guardian_id && (gEmail || gPhone)) {
          const gid = await ensureGuardianLink({ studentUserId: uid, guardianEmail: gEmail, guardianPhone: gPhone });
          await query(
            `INSERT INTO public.student_details (user_id, roll, guardian_id, parent_email, parent_mobile)
             VALUES ($1::uuid,$2,NULLIF($3::text,''),NULLIF($4::text,''),NULLIF($5::text,''))
             ON CONFLICT (user_id) DO UPDATE SET roll=EXCLUDED.roll,
               guardian_id=COALESCE(EXCLUDED.guardian_id, public.student_details.guardian_id),
               parent_email=COALESCE(EXCLUDED.parent_email, public.student_details.parent_email),
               parent_mobile=COALESCE(EXCLUDED.parent_mobile, public.student_details.parent_mobile)`,
            [uid, String(r.roll), gid, gEmail, gPhone]);
        } else {
          await query(
            `INSERT INTO public.student_details (user_id, roll, parent_email, parent_mobile)
             VALUES ($1::uuid,$2,NULLIF($3::text,''),NULLIF($4::text,''))
             ON CONFLICT (user_id) DO UPDATE SET roll=EXCLUDED.roll,
               parent_email=COALESCE(EXCLUDED.parent_email, public.student_details.parent_email),
               parent_mobile=COALESCE(EXCLUDED.parent_mobile, public.student_details.parent_mobile)`,
            [uid, String(r.roll), gEmail, gPhone]);
        }
        created++;
      }
    } catch (e) { errors.push(String((e as Error)?.message ?? e)); }
  }
  return ok({ created, errors }, created ? 201 : 400);
}
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
