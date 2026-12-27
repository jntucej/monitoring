import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveHodContext } from "@/lib/hod/context-resolver";

function source(module: string) { return { module, retrievedAt: new Date().toISOString() }; }
type RO<T> = { ok: true; data: T; source: { module: string; retrievedAt: string } } | { ok: false; reason: string; message: string; source: { module: string; retrievedAt: string } };
function ok<T>(m: string, d: T): RO<T> { return { ok: true, data: d, source: source(m) }; }
function fail(m: string, r: string, msg: string): RO<never> { return { ok: false, reason: r, message: msg, source: source(m) }; }

async function safeCtx(auth: AuthContext) {
  try { return { ok: true as const, ctx: await resolveHodContext(auth) }; }
  catch (e) { return { ok: false as const, out: fail("hod.context", e instanceof Error ? e.message : "ERR", "HOD context could not be resolved.") }; }
}

export async function getHodContext(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out; return ok("hod.context", g.ctx);
}
export async function getHodDashboard(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  return ok("hod.dashboard", { hodId: g.ctx.hodId, name: g.ctx.name, departmentId: g.ctx.departmentId, departmentName: g.ctx.departmentName });
}
export async function getHodFaculty(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  try {
    const { rows } = await query(`SELECT id, name, unique_id, role FROM public.users WHERE role IN ('faculty','hod') AND ($1::text IS NULL OR department_id = $1) ORDER BY name LIMIT 100`, [g.ctx.departmentId]);
    return ok("hod.faculty", { faculty: rows });
  } catch (e) { return fail("hod.faculty", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
export async function getHodContents(auth: AuthContext): Promise<RO<any>> {
  try {
    const { rows } = await query(`SELECT id, title, type, created_at FROM public.contents ORDER BY created_at DESC LIMIT 50`).catch(() => ({ rows: [] as any[] }));
    return ok("hod.contents", { contents: rows });
  } catch (e) { return fail("hod.contents", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
export async function getHodSchedule(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  try {
    const { rows } = await query(`SELECT * FROM public.class_schedule WHERE status = 'active' ORDER BY weekday, start_time LIMIT 100`);
    return ok("hod.schedule", { sessions: rows });
  } catch (e) { return fail("hod.schedule", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
export async function getHodPulse(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  try {
    const { rows } = await query(`SELECT COUNT(*)::text AS n FROM public.users WHERE role = 'student' AND ($1::text IS NULL OR department_id = $1)`, [g.ctx.departmentId]);
    return ok("hod.pulse", { studentCount: rows[0]?.n });
  } catch (e) { return fail("hod.pulse", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
export async function getHodStudents(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  try {
    const { rows } = await query(`SELECT id, name, unique_id FROM public.users WHERE role = 'student' AND ($1::text IS NULL OR department_id = $1) ORDER BY name LIMIT 200`, [g.ctx.departmentId]);
    return ok("hod.students", { students: rows });
  } catch (e) { return fail("hod.students", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
export async function getHodClasses(auth: AuthContext): Promise<RO<any>> {
  const g = await safeCtx(auth); if (!g.ok) return g.out;
  try {
    const { rows } = await query(`SELECT id, name, year, section, department_id FROM public.classes ORDER BY year, section LIMIT 100`);
    return ok("hod.classes", { classes: rows });
  } catch (e) { return fail("hod.classes", "RETRIEVAL_FAILED", e instanceof Error ? e.message : "err"); }
}
