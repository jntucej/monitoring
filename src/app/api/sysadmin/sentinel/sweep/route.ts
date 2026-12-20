import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

// Column each source table exposes as "row was created/updated at".
// campus_occupancy has no created_at — it's a live-state table with
// last_updated instead, so the sweep uses that for the window filter.
const RULE_SOURCES: Record<string, { table: string; time_col: string }> = {
  "location_exceptions": { table: "location_exceptions", time_col: "created_at" },
  "location_devices": { table: "location_devices", time_col: "created_at" },
  "campus_occupancy": { table: "campus_occupancy", time_col: "last_updated" },
  "login_attempts": { table: "login_attempts", time_col: "last_attempt_at" },
  "audit_logs": { table: "audit_logs", time_col: "created_at" },
};

/**
 * GET /api/sysadmin/sentinel/sweep
 *
 * Run the deterministic sentinel sweep now (read-only against operational
 * tables, writes only to security_incidents + domain_outbox). Normally the
 * background worker invokes the same logic on a schedule; this endpoint
 * lets an operator force a sweep without waiting.
 *
 * Body: { rules?: string[] } — optional rule_key filter.
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const allowedRoles = ["super_admin", "admin", "sysadmin", "supervisor", "security_lead", "operator"];
  if (!allowedRoles.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "role not in sentinel sweep scope", 403);
  }
  const { rows: ruleRows } = await query(
    `SELECT rule_key, spec, severity, dedupe_window_minutes
       FROM public.sentinel_rules WHERE active = TRUE`
  );
  const fired: Array<{ rule: string; incident_id: string; title: string }> = [];
  for (const r of ruleRows) {
    const spec = (r.spec ?? {}) as Record<string, unknown>;
    const source = RULE_SOURCES[String(spec.source ?? "")];
    if (!source) continue; // unknown source — skip, don't guess
    const threshold = Number(spec.threshold ?? 0);
    const windowMin = Number(r.dedupe_window_minutes ?? 30);
    const windowSince = new Date(Date.now() - windowMin * 60_000).toISOString();
    const dedupeKey = `rule:${r.rule_key}:${source.table}`;
    // Time column is a fixed allowlist per source (RULE_SOURCES), not user input.
    const { rows: countRows } = await query(
      `SELECT COUNT(*)::int AS n FROM public.${source.table}
        WHERE ${source.time_col} >= $1`,
      [windowSince]
    );
    const n = countRows[0]?.n ?? 0;
    if (threshold > 0 && n >= threshold) {
      const title = `Rule ${r.rule_key}: ${source.table} count ${n} ≥ ${threshold} in ${windowMin}m window`;
      const res = await query(
        `INSERT INTO public.security_incidents
           (severity, source_entity, detected_by, dedupe_key, title, summary, evidence, tenant_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'cej')
         ON CONFLICT (tenant_id, dedupe_key) DO UPDATE
           SET last_seen_at = now(),
               occurrence_count = security_incidents.occurrence_count + 1,
               updated_at = now()
         RETURNING id::text`,
        [r.severity, source.table, `rule:${r.rule_key}`, dedupeKey, title,
         `Count=${n} since ${windowSince}`, JSON.stringify({ n, window_since: windowSince, source: source.table })]
      );
      const incidentId = res.rows[0]?.id as string;
      await query(
        `INSERT INTO public.domain_outbox (event_type, payload, status)
         VALUES ('security.incident', $1, 'PENDING')`,
        [JSON.stringify({ incident_id: incidentId, rule: r.rule_key, source, count: n })]
      );
      fired.push({ rule: r.rule_key, incident_id: incidentId, title });
    }
  }
  return ok({ fired, evaluated: ruleRows.length, at: new Date().toISOString() });
}

export const GET = withAuthorization(handleGet, {});
