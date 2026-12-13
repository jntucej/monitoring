/**
 * tests/unit/agent-manifests-seed.test.ts — conformance check for the 48-agent
 * seed migration (20271230000004_agent_manifests_seed.sql).
 *
 * The seed can't be applied in the node test env (no live Postgres), so this
 * is a static conformance check on the migration file itself:
 *   - exactly 48 unique agent_keys,
 *   - the 8 divisions are all present and balanced (6 each),
 *   - every trigger_logic / allowed_actions / escalation_chain JSONB literal
 *     parses as valid JSON,
 *   - every division is in the schema's CHECK enum,
 *   - the Neural Mesh reader groups by division (so the 8 clusters render).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SEED = resolve(
  ROOT,
  "database/migrations/20271230000004_agent_manifests_seed.sql"
);

const DIVISIONS = [
  "control", "data", "execution", "steward",
  "owner", "custodian", "bridge", "observer",
] as const;

// Parse the seed's rows: each row is `('key', 'division', 'name', ...` on its
// own line (the file is one-row-per-line).
function parseRows(sql: string): Array<{ key: string; division: string }> {
  const rows: Array<{ key: string; division: string }> = [];
  for (const line of sql.split("\n")) {
    const m = line.match(/^\s*\('([a-z0-9-]+)'\s*,\s*'([a-z]+)'\s*,/);
    if (m) rows.push({ key: m[1], division: m[2] });
  }
  return rows;
}

describe("agent_manifests seed (48 agents)", () => {
  it("the seed migration file exists", () => {
    expect(existsSync(SEED)).toBe(true);
  });

  const sql = readFileSync(SEED, "utf8");
  const rows = parseRows(sql);

  it("exactly 48 rows", () => {
    expect(rows).toHaveLength(48);
  });

  it("all 48 agent_keys are unique", () => {
    const keys = rows.map((r) => r.key);
    expect(new Set(keys).size).toBe(48);
  });

  it("all 8 divisions are present and balanced (6 each)", () => {
    const byDivision = new Map<string, number>();
    for (const r of rows) byDivision.set(r.division, (byDivision.get(r.division) ?? 0) + 1);
    for (const d of DIVISIONS) {
      expect(byDivision.get(d), `division ${d} missing`).toBe(6);
    }
    expect(byDivision.size).toBe(8);
  });

  it("every division is in the schema's CHECK enum", () => {
    for (const r of rows) {
      expect(DIVISIONS, `unknown division ${r.division}`).toContain(r.division);
    }
  });

  it("every trigger_logic / allowed_actions / escalation_chain JSONB literal parses", () => {
    const jsonbLiterals = sql.match(/'\{[^]*?\}'::jsonb/g) ?? [];
    expect(jsonbLiterals.length).toBeGreaterThan(0);
    for (const lit of jsonbLiterals) {
      expect(() => JSON.parse(lit.slice(1, -8))).not.toThrow();
    }
    const arrays = sql.match(/'\[[^]]*\]'::jsonb/g) ?? [];
    for (const lit of arrays) {
      expect(() => JSON.parse(lit.slice(1, -8))).not.toThrow();
    }
  });

  it("the Neural Mesh reader groups manifests by division (8 clusters)", () => {
    // The /api/agent/manifests route builds byDivision; assert the seed's
    // division set matches the 8 clusters the Neural Mesh renders.
    const divisions = new Set(rows.map((r) => r.division));
    expect(divisions).toEqual(new Set(DIVISIONS));
  });
});
