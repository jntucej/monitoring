import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export interface HodContext {
  hodId: string;
  name: string | null;
  departmentId: string | null;
  departmentName: string | null;
  resolvedAt: string;
}

export async function resolveHodContext(auth: AuthContext): Promise<HodContext> {
  const { rows } = await query<{ id: string; name: string | null; department_id: string | null }>(
    `SELECT id, name, department_id FROM public.users WHERE id = $1::uuid AND role IN ('hod','admin','sysadmin') LIMIT 1`,
    [auth.userId],
  );
  const u = rows[0];
  if (!u) throw new Error("HOD_NOT_FOUND");
  let deptName: string | null = null;
  if (u.department_id) {
    const d = await query<{ name: string }>(`SELECT name FROM public.departments WHERE code = $1 OR id::text = $1 LIMIT 1`, [u.department_id]).catch(() => ({ rows: [] as { name: string }[] }));
    deptName = d.rows[0]?.name ?? null;
  }
  return { hodId: u.id, name: u.name, departmentId: u.department_id, departmentName: deptName, resolvedAt: new Date().toISOString() };
}
