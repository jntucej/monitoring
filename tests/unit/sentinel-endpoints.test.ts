// Tests for the new sentinel endpoints' SQL shape — runs against a real
// Postgres (CI scratch DB via scripts/check-migrations.sh semantics).
//
// These are integration tests: they require a running PG with the
// migrations applied. Skip gracefully when DATABASE_URL is unset so
// `npm test` stays green on a bare dev box.

import { describe, it, expect, beforeAll } from "vitest";

const hasDb = Boolean(process.env.DATABASE_URL ?? process.env.POSTGRES_HOST);

describe.skipIf(!hasDb)("/api/sysadmin/sentinel", () => {
  beforeAll(async () => {
    // The worker's sentinel_sweep job + the sweep route both write to
    // security_incidents. Just verify the table exists so the tests don't
    // silently run against a missing schema.
    const { query } = await import("@/lib/postgres");
    await query("SELECT 1 FROM public.security_incidents LIMIT 0");
    await query("SELECT 1 FROM public.sentinel_rules LIMIT 0");
  });

  it("sentinel_rules seed is replay-safe", async () => {
    const { query } = await import("@/lib/postgres");
    const { rows } = await query(
      `SELECT rule_key FROM public.sentinel_rules ORDER BY rule_key`
    );
    expect(rows.length).toBeGreaterThanOrEqual(5);
    const keys = rows.map((r: { rule_key: string }) => r.rule_key);
    // No duplicates after a hypothetical re-seed.
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("manual incident upsert is deduped by (tenant_id, dedupe_key)", async () => {
    const { query } = await import("@/lib/postgres");
    const key = `test:${Math.random().toString(36).slice(2)}`;
    await query(
      `INSERT INTO public.security_incidents
         (title, severity, detected_by, dedupe_key, tenant_id)
       VALUES ($1, $2, 'manual', $3, 'cej')
       ON CONFLICT (tenant_id, dedupe_key) DO UPDATE
         SET last_seen_at = now(), occurrence_count = security_incidents.occurrence_count + 1`,
      ["test incident", "LOW", key]
    );
    await query(
      `INSERT INTO public.security_incidents
         (title, severity, detected_by, dedupe_key, tenant_id)
       VALUES ($1, $2, 'manual', $3, 'cej')
       ON CONFLICT (tenant_id, dedupe_key) DO UPDATE
         SET last_seen_at = now(), occurrence_count = security_incidents.occurrence_count + 1`,
      ["test incident", "LOW", key]
    );
    const { rows } = await query(
      `SELECT occurrence_count FROM public.security_incidents
        WHERE tenant_id = 'cej' AND dedupe_key = $1`,
      [key]
    );
    expect(rows.length).toBe(1);
    expect(rows[0].occurrence_count).toBe(2);
  });

  it("outbox insert for security.incident has the required columns", async () => {
    const { query } = await import("@/lib/postgres");
    const { rows } = await query(
      `INSERT INTO public.domain_outbox (event_type, payload, status)
       VALUES ('security.incident', $1, 'PENDING') RETURNING id::text`,
      [JSON.stringify({ incident_id: "manual-test" })]
    );
    expect(rows.length).toBe(1);
    // Clean up so the CI DB doesn't accumulate test outbox rows.
    await query(`DELETE FROM public.domain_outbox WHERE id = $1::uuid`, [rows[0].id]);
  });
});
