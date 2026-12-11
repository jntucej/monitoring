import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/muster/active — the single ACTIVE muster event, if any.
 *
 * Optional `?expand=groups` adds a per-group breakdown aggregated from
 * `muster_roll_entries` joined with the current-day presence ledger so the
 * UI can render Categorized / Uncategorized (and per-block / per-dept)
 * cards without a second round-trip.
 */
async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const expand = req.nextUrl.searchParams.get("expand") === "groups";

  const r = await query(
    `SELECT m.id::text AS id, m.scope_type, m.scope_ref, m.reason, m.status,
            m.total_present_snapshot, m.safe_count, m.needs_assistance_count,
            m.started_at, m.closed_at,
            COALESCE(u.full_name, u.email) AS initiated_by_name,
            (SELECT COUNT(*) FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'SAFE') AS safe_now,
            (SELECT COUNT(*) FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'NEEDS_ASSISTANCE') AS needs_assist_now
     FROM public.muster_events m
     LEFT JOIN public.users u ON u.id = m.initiated_by
     WHERE m.status = 'ACTIVE'
     ORDER BY m.started_at DESC LIMIT 1`,
  );
  if (r.rows.length === 0) return ok({ active: null });

  const active = r.rows[0];

  if (!expand) return ok({ active });

  // Per-group breakdown: Categorized vs Uncategorized, plus a taxonomy_path
  // rollup for drilldown (e.g. hostel block, department, branch).
  const groups = await query(
    `SELECT
       CASE
         WHEN e.is_categorized THEN 'Categorized'
         ELSE 'Uncategorized'
       END AS group_key,
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE e.status = 'SAFE')::int AS safe,
       COUNT(*) FILTER (WHERE e.status = 'NEEDS_ASSISTANCE')::int AS needs,
       COUNT(*) FILTER (WHERE e.status = 'UNACCOUNTED')::int AS unaccounted
     FROM public.muster_roll_entries e
     WHERE e.muster_id = $1::uuid
     GROUP BY 1
     ORDER BY CASE group_key WHEN 'Uncategorized' THEN 1 ELSE 0 END`,
    [active.id],
  );

  // Taxonomy rollup: top-level key of resolved_taxonomy_path (block / dept / category).
  const tax = await query(
    `SELECT
       COALESCE(e.taxonomy_snapshot ->> 'primary_department_or_unit',
                e.taxonomy_snapshot ->> 'department_code',
                e.taxonomy_snapshot ->> 'block',
                'Uncategorized') AS group_key,
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE e.status = 'SAFE')::int AS safe,
       COUNT(*) FILTER (WHERE e.status = 'NEEDS_ASSISTANCE')::int AS needs,
       COUNT(*) FILTER (WHERE e.status = 'UNACCOUNTED')::int AS unaccounted
     FROM public.muster_roll_entries e
     WHERE e.muster_id = $1::uuid
     GROUP BY 1
     HAVING COUNT(*) > 1
     ORDER BY total DESC
     LIMIT 12`,
    [active.id],
  );

  return ok({
    active,
    groups: groups.rows,
    taxonomy_groups: tax.rows,
  });
}

export const GET = withAuthorization(handleGet, {});
