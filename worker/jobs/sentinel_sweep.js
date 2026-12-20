import { query, getWorkerDbPool } from '../db.js';

/**
 * Scheduled Job: Sentinel security sweep.
 *
 * Runs the deterministic detection rules seeded in public.sentinel_rules
 * (migration 20271231000003) against live operational tables and upserts
 * into public.security_incidents. Read-only with respect to Gate Monitor
 * data — the only writes are to the sentinel's own incident + outbox rows.
 *
 * Mirrors the on-demand endpoint /api/sysadmin/sentinel/sweep so operators
 * and the scheduler share one code path of rule evaluation.
 */
export default async function sentinelSweep() {
  // RLS on sentinel tables is keyed to gate_app via the web app's set_config
  // session vars; the worker's role does not need those to read the catalog
  // (sentinel_rules is app-role readable) and only writes to sentinel-owned
  // tables through the app-role pool that getWorkerDbPool() hands us.
  try {
    // Force RLS session context for any RLS-gated tables we may touch.
    const pool = getWorkerDbPool();
    const client = await pool.connect();
    try {
      await client.query("SELECT set_config('app.current_role', 'gate_app', false)");
    } finally {
      client.release();
    }

    const RULE_SOURCES = {
      gate_exceptions: { table: 'gate_exceptions', time_col: 'created_at' },
      gate_devices: { table: 'gate_devices', time_col: 'created_at' },
      campus_occupancy: { table: 'campus_occupancy', time_col: 'last_updated' },
      login_attempts: { table: 'login_attempts', time_col: 'last_attempt_at' },
      audit_logs: { table: 'audit_logs', time_col: 'created_at' },
    };

    const { rows: ruleRows } = await query(
      `SELECT rule_key, spec, severity, dedupe_window_minutes FROM public.sentinel_rules WHERE active = TRUE`
    );

    const fired = [];
    for (const r of ruleRows) {
      const spec = r.spec ?? {};
      const source = RULE_SOURCES[String(spec.source ?? '')];
      if (!source) continue;
      const threshold = Number(spec.threshold ?? 0);
      if (threshold <= 0) continue;
      const windowMin = Number(r.dedupe_window_minutes ?? 30);
      const windowSince = new Date(Date.now() - windowMin * 60_000).toISOString();
      const dedupeKey = `rule:${r.rule_key}:${source.table}`;

      const { rows: countRows } = await query(
        `SELECT COUNT(*)::int AS n FROM public.${source.table} WHERE ${source.time_col} >= $1`,
        [windowSince]
      );
      const n = countRows[0]?.n ?? 0;
      if (n < threshold) continue;

      const title = `Rule ${r.rule_key}: ${source.table} count ${n} >= ${threshold} in ${windowMin}m window`;
      await query(
        `INSERT INTO public.security_incidents
           (severity, source_entity, detected_by, dedupe_key, title, summary, evidence, tenant_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'cej')
         ON CONFLICT (tenant_id, dedupe_key) DO UPDATE
           SET last_seen_at = now(),
               occurrence_count = public.security_incidents.occurrence_count + 1,
               updated_at = now()`,
        [r.severity, source.table, `rule:${r.rule_key}`, dedupeKey, title,
         `Count=${n} since ${windowSince}`,
         JSON.stringify({ n, window_since: windowSince, source: source.table })]
      );
      fired.push(r.rule_key);
    }

    if (fired.length > 0) {
      console.log(`[sentinel-sweep] fired ${fired.length} rule(s): ${fired.join(', ')}`);
    }
  } catch (err) {
    console.error('[sentinel-sweep] failed:', err?.message ?? err);
  }
}
