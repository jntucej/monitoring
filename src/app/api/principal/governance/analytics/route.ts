import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

function parseRange(sp: URLSearchParams): number {
  const r = sp.get("range");
  if (r === "90d") return 90;
  return 30;
}

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const days = parseRange(req.nextUrl.searchParams);
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const priorSince = new Date(Date.now() - (days + 30) * 86400_000).toISOString();
  const seriesStart = new Date(Date.now() - (days - 1) * 86400_000).toISOString().slice(0, 10);

  try {
    const [overview, series, byResource, byDepartment, overdue, escalations] = await Promise.all([
      query<Record<string, string | number>>(
        `SELECT
           (SELECT COUNT(*)::int FROM public.cases WHERE state IN ('CREATED','OPEN'))::int AS open_cases,
           (SELECT COUNT(*)::int FROM public.cases WHERE state IN ('CREATED','OPEN') AND sla_due_at IS NOT NULL AND sla_due_at < NOW())::int AS overdue_cases,
           (SELECT COUNT(*)::int FROM public.cases WHERE created_at >= $1) AS created_range,
           (SELECT COUNT(*)::int FROM public.cases WHERE created_at >= $2 AND created_at < $1)::int AS created_prior,
           (SELECT COUNT(*)::int FROM public.decisions WHERE timestamp >= $1) AS decisions_range`,
        [since, priorSince],
      ),
      query<{ day: string; audit: number; decisions: number; cases: number; resolved: number }>(
        `SELECT d::date::text AS day,
                (SELECT COUNT(*)::int FROM public.audit_events ae WHERE ae.created_at >= d::timestamp AND ae.created_at < (d + 1 * interval '1 day')::timestamp) AS audit,
                (SELECT COUNT(*)::int FROM public.decisions de WHERE de.timestamp >= d::timestamp AND de.timestamp < (d + 1 * interval '1 day')::timestamp) AS decisions,
                (SELECT COUNT(*)::int FROM public.cases c WHERE c.created_at >= d::timestamp AND c.created_at < (d + 1 * interval '1 day')::timestamp) AS cases,
                (SELECT COUNT(*)::int FROM public.cases c WHERE c.resolved_at >= d::timestamp AND c.resolved_at < (d + 1 * interval '1 day')::timestamp) AS resolved
           FROM generate_series($1::date, now()::date, '1 day') d
          ORDER BY d`,
        [seriesStart],
      ),
      query<{ resource: string | null; cnt: number }>(
        `SELECT COALESCE(resource, 'unknown') AS resource, COUNT(*)::int AS cnt
           FROM public.audit_events
          WHERE created_at >= $1
          GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
        [since],
      ),
      query<{ department: string | null; cnt: number }>(
        `SELECT COALESCE(authority_context, 'unassigned') AS department, COUNT(*)::int AS cnt
           FROM public.cases
          WHERE created_at >= $1
          GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
        [since],
      ),
      query<Record<string, unknown>>(
        `SELECT id, ref, type, subject_type, subject_id, state, risk,
                authority_role, sla_due_at, created_at, resolved_at
           FROM public.cases
          WHERE state IN ('CREATED','OPEN')
            AND sla_due_at IS NOT NULL
            AND sla_due_at < NOW()
          ORDER BY sla_due_at ASC
          LIMIT 100`,
      ),
      query<Record<string, unknown>>(
        `SELECT id, case_id, severity, status, created_at
           FROM public.escalations
          WHERE status = 'OPEN'
          ORDER BY created_at DESC
          LIMIT 100`,
      ),
    ]);

    const ov = overview.rows[0] ?? {};
    return ok({
      range: `${days}d`,
      since,
      overview: {
        open_cases: Number(ov.open_cases ?? 0),
        overdue_cases: Number(ov.overdue_cases ?? 0),
        created_range: Number(ov.created_range ?? 0),
        created_prior: Number(ov.created_prior ?? 0),
        decisions_range: Number(ov.decisions_range ?? 0),
      },
      series: {
        days,
        points: series.rows.map((r) => ({
          day: r.day,
          audit: Number(r.audit ?? 0),
          decisions: Number(r.decisions ?? 0),
          cases: Number(r.cases ?? 0),
          resolved: Number(r.resolved ?? 0),
        })),
      },
      byResource: byResource.rows.map((r) => ({ resource: r.resource ?? "unknown", count: Number(r.cnt ?? 0) })),
      byDepartment: byDepartment.rows.map((r) => ({ department: r.department ?? "unassigned", count: Number(r.cnt ?? 0) })),
      overdue: overdue.rows,
      escalations: escalations.rows,
      generated_at: new Date().toISOString(),
    });
  } catch (err) {
    return fail("INTERNAL", err instanceof Error ? err.message : "Failed to load governance analytics", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
