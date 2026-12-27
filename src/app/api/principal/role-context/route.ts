// /api/principal/role-context
// GET — cross-role campus health aggregation for the principal.
//
// The principal is the data owner and needs a single screen that answers
// "how is the campus running across every role right now?" — combining the
// signals each role's dashboard surfaces (HOD faculty/attendance, Supervisor
// security/incidents, admin approval pressure) into one reactive overview.
//
// One call returns:
//   roles[]   — per-role health: open items, severity, drill-to href
//   campus    — aggregate counts (active people, on-campus, open escalations,
//                open incidents, open alerts)
//   attendance— institution-wide today (present/absent/late of students)
//
// Null-tolerant: every loader degrades to zero/empty on a missing table —
// never a 500, never fabricated numbers.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { roleLabel } from "@/lib/role-meta";

async function safeRows<T extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]> {
  return query<T>(sql, params as never[]).then((r) => r.rows ?? []).catch(() => [] as T[]);
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [
    openByStage,
    openIncidents,
    openAlerts,
    activePeople,
    onCampus,
    studentAttendance,
    facultyAttendance,
  ] = await Promise.all([
    // Approval tickets open at each role's stage (cross-role pressure).
    safeRows<{ stage: string; n: number }>(
      `SELECT COALESCE(current_stage, 'unknown') AS stage, COUNT(*)::int AS n
         FROM permissions
        WHERE status IN ('PENDING','ESCALATED')
        GROUP BY COALESCE(current_stage, 'unknown')
        ORDER BY n DESC`,
    ),
    // Open security incidents.
    safeRows<{ n: number; critical: number }>(
      `SELECT COUNT(*)::int AS n,
              COUNT(*) FILTER (WHERE severity IN ('critical','high'))::int AS critical
         FROM alerts
        WHERE resolved = FALSE`,
    ),
    // Unresolved alerts total.
    safeRows<{ n: number }>(`SELECT COUNT(*)::int AS n FROM alerts WHERE resolved = FALSE`),
    // Active people on the platform.
    safeRows<{ n: number }>(`SELECT COUNT(*)::int AS n FROM users WHERE status = 'ACTIVE'`),
    // Currently on campus (IN).
    safeRows<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM campus_occupancy WHERE current_status = 'IN'`,
    ),
    // Today's student attendance rollup.
    safeRows<{ present: number; absent: number; late: number; total: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('present','present_online','present_offline','present_counted','present_verified','PRESENT'))::int AS present,
         COUNT(*) FILTER (WHERE status IN ('absent','ABSENT'))::int AS absent,
         COUNT(*) FILTER (WHERE status IN ('late','LATE'))::int AS late,
         COUNT(*)::int AS total
        FROM attendance_records
       WHERE date = CURRENT_DATE
         AND person_id IN (SELECT id FROM users WHERE role = 'student')`,
    ),
    // Today's faculty attendance rollup.
    safeRows<{ present: number; total: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'PRESENT')::int AS present,
         COUNT(*)::int AS total
        FROM attendance_records
       WHERE date = CURRENT_DATE
         AND person_id IN (SELECT id FROM users WHERE role IN ('faculty','hod'))`,
    ),
  ]);

  const openStageMap: Record<string, number> = {};
  for (const r of openByStage) openStageMap[r.stage] = r.n;

  // Role → which approval stage(s) represent their open work, + drill link.
  const ROLE_STAGES: Array<{ role: string; stages: string[]; drill: string }> = [
    { role: "hod", stages: ["hod"], drill: "/principal/operations" },
    { role: "faculty", stages: ["hod", "faculty"], drill: "/principal/people" },
    { role: "supervisor", stages: ["supervisor", "warden_or_principal"], drill: "/principal/operations/incidents" },
    { role: "hostel_manager", stages: ["hostel_manager", "deputy_warden"], drill: "/principal/operations/hostel" },
    { role: "oie", stages: ["oie", "exam_branch"], drill: "/principal/examinations" },
    { role: "principal", stages: ["principal", "warden_or_principal"], drill: "/principal/approvals" },
  ];

  const roles = ROLE_STAGES.map(({ role, stages, drill }) => {
    const open = stages.reduce((sum, st) => sum + (openStageMap[st] ?? 0), 0);
    return {
      role,
      label: roleLabel(role),
      open,
      drill,
    };
  });

  const inc = openIncidents[0] ?? { n: 0, critical: 0 };
  const alerts = openAlerts[0] ?? { n: 0 };
  const active = activePeople[0] ?? { n: 0 };
  const inside = onCampus[0] ?? { n: 0 };
  const stu = studentAttendance[0] ?? { present: 0, absent: 0, late: 0, total: 0 };
  const fac = facultyAttendance[0] ?? { present: 0, total: 0 };

  const stuPct = stu.total > 0 ? Math.round((stu.present / stu.total) * 100) : null;
  const facPct = fac.total > 0 ? Math.round((fac.present / fac.total) * 100) : null;

  return ok({
    generatedAt: new Date().toISOString(),
    campus: {
      activePeople: Number(active.n),
      onCampus: Number(inside.n),
      openIncidents: Number(inc.n),
      criticalIncidents: Number(inc.critical),
      openAlerts: Number(alerts.n),
    },
    attendance: {
      student: { present: Number(stu.present), absent: Number(stu.absent), late: Number(stu.late), total: Number(stu.total), pct: stuPct },
      faculty: { present: Number(fac.present), total: Number(fac.total), pct: facPct },
    },
    roles,
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal", "admin", "sysadmin"],
});
