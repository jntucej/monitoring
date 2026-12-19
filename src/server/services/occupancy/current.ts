import { findZones, countInsideByRole, countOutsideByRole } from "@/server/repositories/occupancy/findZones";
import { query } from "@/lib/postgres";
import type { OccupancyStats } from "@/lib/analytics-types";

export async function getCurrentOccupancy(): Promise<OccupancyStats> {
  const [zones, byRole, byRoleOut, deptRows] = await Promise.all([
    findZones(),
    countInsideByRole(),
    countOutsideByRole(),
    query<{ code: string; name: string; ins: number }>(
      `SELECT d.code AS code, d.name AS name, COALESCE(cnt.cnt, 0)::int AS ins
         FROM public.departments d
         LEFT JOIN LATERAL (
           SELECT count(*) AS cnt
             FROM public.campus_occupancy co
             JOIN public.users u ON u.id = co.user_id
            WHERE co.current_status = 'IN'
              AND u.department_id = d.code
         ) cnt ON true`,
    ),
  ]);

  const roleToType = (r: string): keyof OccupancyStats["byType"] | null => {
    if (r === "student") return "student";
    if (r === "faculty") return "faculty";
    if (r === "staff" || r === "worker") return r as "staff" | "worker";
    if (r === "visitor") return "visitor";
    if (r === "parent" || r === "guardian") return "parent";
    return null;
  };

  const byType: OccupancyStats["byType"] = {
    student: 0, faculty: 0, staff: 0, worker: 0, visitor: 0, parent: 0,
  };
  let total = 0;
  for (const row of byRole) {
    total += row.count;
    const key = roleToType(row.role);
    if (key) byType[key] += row.count;
  }

  const byTypeOut: OccupancyStats["byType"] = {
    student: 0, faculty: 0, staff: 0, worker: 0, visitor: 0, parent: 0,
  };
  let totalOut = 0;
  for (const row of byRoleOut) {
    totalOut += row.count;
    const key = roleToType(row.role);
    if (key) byTypeOut[key] += row.count;
  }

  const capacity = zones.reduce((sum, z) => sum + z.capacity, 0);

  const byDepartment: Record<string, number> = {};
  for (const r of deptRows.rows) {
    byDepartment[r.code] = Number(r.ins ?? 0);
  }

  // Average presence across all known users (students + staff + faculty + workers + visitors + parents)
  // Approximated as total inside / (total inside + total outside) * 100
  const totalKnown = total + totalOut;
  const averagePresencePct = totalKnown > 0 ? Math.round((total / totalKnown) * 100) : 0;

  return {
    total,
    totalOut,
    averagePresencePct,
    byType,
    byTypeOut,
    byDepartment,
    lastUpdated: new Date().toISOString(),
    zones,
    capacity,
  };
}