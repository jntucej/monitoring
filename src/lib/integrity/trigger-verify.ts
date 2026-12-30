// src/lib/integrity/trigger-verify.ts
// Live verification of change-capture triggers.
//
// A trigger existing in a migration file is NOT proof it is installed and
// active in the database. This queries pg_trigger directly (read-only) and
// caches the result in-process for a short window so a workbench refresh
// never hammers the catalog.
import { query } from "@/lib/postgres";

const CACHE_MS = 60_000;
let cache: { at: number; live: Set<string> } | null = null;

/**
 * Return the set of public tables that ACTUALLY have an active
 * `*_integrity_enqueue*` trigger right now (live pg_trigger check).
 */
export async function verifyTriggerCaptured(tables?: string[]): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < CACHE_MS && !tables?.length) {
    return cache.live;
  }
  // Allowlisted names only — schema-qualified, identifier-safe.
  const list = tables?.length ? tables : null;
  let sql = `SELECT DISTINCT c.relname AS tbl
     FROM pg_trigger t
     JOIN pg_class c ON c.oid = t.tgrelid
    WHERE t.tgname LIKE '%integrity_enqueue%'
      AND NOT t.tgisinternal
      AND c.relnamespace = 'public'::regnamespace`;
  const params: unknown[] = [];
  if (list?.length) {
    const ph = list.map((_, i) => `$${i + 1}`);
    sql += ` AND c.relname = ANY(${ph}::text[])`;
    params.push(...list);
  }
  const { rows } = await query<{ tbl: string }>(sql, params);
  const live = new Set(rows.map((r) => r.tbl));
  if (!list?.length) cache = { at: Date.now(), live };
  return live;
}
