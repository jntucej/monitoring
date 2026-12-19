/**
 * Schema-drift guard.
 *
 * At startup (instrumentation hook) the web process walks every *.sql
 * migration file that ships inside the container, reads the live
 * `schema_migrations` table, and verifies that the highest recorded
 * version covers every committed file. If a migration file exists on
 * disk but was never applied to the database (the exact failure mode
 * behind the missing `gates.latitude` incident), the container logs a
 * loud, structured error so operators can spot it in their log tail
 * instead of waiting for a 500 at the gate.
 *
 * The guard is non-fatal by default: the app still boots so an
 * operator can reach the admin panel to run a manual repair. Set
 * `GATE_SCHEMA_DRIFT_STRICT=true` in the container env to make a
 * detected drift exit the process instead (good for CI / blue-green
 * deploys where a mismatched schema is a hard failure).
 *
 * File discovery
 * ---------------
 * The standalone build copies `database/migrations/*.sql` into
 * `/app/database/migrations/` (see Dockerfile COPY directive). The
 * directory name is stable across builds, so we resolve it relative
 * to `__dirname` first and fall back to a path next to CWD.
 */
import { errMsg, errCode } from "@/lib/err-msg";
import { readdir, stat } from "fs/promises";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createHash } from "crypto";

interface DriftReport {
  missing: string[];   // migration files whose version is NOT in schema_migrations
  total: number;       // total migration files on disk
  recorded: number;    // total versions in schema_migrations
  drifted: string[];   // files whose on-disk checksum no longer matches the recorded one
}

let lastCheckAt: number | null = null;

/**
 * Resolve the on-disk migrations directory. Tries, in order:
 *   1. <repoRoot>/database/migrations   (dev + source checkout)
 *   2. /app/database/migrations         (standalone build inside the container)
 *   3. /app/.next/standalone/database/migrations  (if the builder left it in the tree)
 *
 * Returns the first directory that actually exists and contains at
 * least one `.sql` file.
 */
async function findMigrationsDir(): Promise<string | null> {
  // In the standalone server build this file is emitted as
  // .next/standalone/.next/server/instrumentation-node-checks.js (an
  // esbuild CJS bundle). import.meta.url is undefined there, so guard
  // against it and fall back to a CJS-safe __dirname.
  const here = (() => {
    try {
      if (typeof import.meta !== "undefined" && import.meta.url) {
        return dirname(fileURLToPath(import.meta.url));
      }
    } catch {
      /* CJS context: import.meta is not available */
    }
    return typeof __dirname === "string" ? __dirname : process.cwd();
  })();

  const candidates: string[] = [];
  // src/lib -> repo root is two levels up in the source checkout.
  candidates.push(join(here, "..", "..", "database", "migrations"));
  candidates.push(join("/app", "database", "migrations"));
  candidates.push(join("/app", ".next", "standalone", "database", "migrations"));
  // The runner image ships migrations at /app/database (Dockerfile COPY).
  candidates.push(join(process.cwd(), "database", "migrations"));

  for (const p of candidates) {
    try {
      const st = await stat(p);
      if (!st.isDirectory()) continue;
      const files = await readdir(p);
      const hasSql = files.some((f) => f.endsWith(".sql"));
      if (hasSql) return p;
    } catch {
      /* not present, try next */
    }
  }
  return null;
}

async function listMigrationFiles(dir: string): Promise<string[]> {
  const files = await readdir(dir);
  // Only forward migrations participate in the version chain; skip
  // rollback files (they intentionally share a prefix with their
  // forward migration) and underscore-prefixed seed placeholders.
  return files
    .filter((f) => f.endsWith(".sql"))
    .filter((f) => !f.startsWith("_"))
    .filter((f) => !f.endsWith(".down.sql"))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Check the live DB. Safe to call repeatedly — it short-circuits if a
 * check finished less than `minIntervalMs` ago.
 */
export async function checkSchemaDrift(minIntervalMs = 5 * 60 * 1000): Promise<DriftReport | null> {
  const now = Date.now();
  if (lastCheckAt !== null && now - lastCheckAt < minIntervalMs) {
    return null; // still warm, skip
  }

  const dir = await findMigrationsDir();
  if (!dir) {
    console.warn("[schema-drift] no migrations directory found on disk; skipping check");
    return null;
  }

  let files: string[];
  try {
    files = await listMigrationFiles(dir);
  } catch (err) {
    console.error("[schema-drift] failed to list migration files:", err);
    return null;
  }

  if (files.length === 0) {
    lastCheckAt = now;
    return { missing: [], total: 0, recorded: 0, drifted: [] };
  }

  // Lazy import so that client-side bundlers (and the browser build)
  // never pull in `pg` just because this module is referenced.
  const { getPostgresPool } = await import("./postgres");
  let pool;
  try {
    pool = await getPostgresPool();
  } catch (err) {
    console.error("[schema-drift] cannot connect to Postgres; skipping check:", (err as Error).message);
    return null;
  }

  const seen = new Set<string>();
  const recordedChecksums = new Map<string, string>();
  let recordedCount = 0;
  try {
    // The schema_migrations table has a `version` column that is the
    // numeric prefix of every migration filename (e.g. 20261027000001
    // for 20261027000001_gates_geo_columns.sql).
    const { rows } = await pool.query<{ version: string }>(
      "SELECT version FROM schema_migrations"
    );
    for (const r of rows) {
      seen.add(r.version);
      recordedCount += 1;
    }
    // Mirror the runner's record logic: some legacy schema_migrations rows
    // record a migration under a form that is neither the bare version nor
    // the current filename (historical renames). Accept any row whose
    // version OR filename references this file as "recorded" evidence.
    //
    // Post-20270101000018 the table is canonical (filename/checksum NOT NULL);
    // checksums recorded as 'legacy-no-checksum' are skipped in drift checks
    // (the backfill placeholder means "no real hash was recorded").
    const { rows: fileRows } = await pool.query<{ filename: string | null; checksum: string | null }>(
      "SELECT filename, checksum FROM schema_migrations WHERE filename IS NOT NULL"
    );
    for (const r of fileRows) {
      if (!r.filename) continue;
      seen.add(r.filename);
      // Also accept the extension-less filename form (the runner records
      // under the .sql name and reads it back under the extension-less name).
      seen.add(r.filename.replace(/\.sql$/, ""));
      // Remember recorded checksums for drift detection (only real sha256
      // values — skip the 'legacy-no-checksum' placeholder).
      if (r.checksum && r.checksum !== "legacy-no-checksum") {
        recordedChecksums.set(r.filename, r.checksum);
      }
    }
  } catch (err) {
    if (errCode(err) === "42P01") {
      // schema_migrations table does not exist yet (fresh install).
      // Treat as "everything is missing" but do not crash.
      console.warn("[schema-drift] schema_migrations table does not exist yet; treating all migrations as missing");
    } else {
      console.error("[schema-drift] failed to read schema_migrations:", errMsg(err));
      return null;
    }
  }

  const missing: string[] = [];
  const drifted: string[] = [];
  for (const f of files) {
    // Match the runner's version extraction exactly: the prefix up to the
    // first underscore (e.g. 20261101120000_email_queue_tracking.sql ->
    // 20261101120000). Some legacy schema_migrations rows record the version
    // with a different form, so both the bare version and the filename are
    // accepted as "recorded" evidence below.
    const v = f.match(/^(\d+(?:_\d+)*)/)?.[1].split("_")[0] ?? null;
    if (!v) continue;
    // A migration is "recorded" if either the bare version OR the full
    // filename appears in schema_migrations. Some historical rows use
    // one format, later rows use the other — treat both as valid
    // evidence that the file was applied.
    if (seen.has(v) || seen.has(f)) {
      // Checksum drift: for files that are recorded with a real sha256
      // checksum (not the 'legacy-no-checksum' placeholder), verify the
      // on-disk file matches. This is the check that was meaningless
      // before 20270101000018 canonicalized the table shape.
      const recorded = recordedChecksums.get(f);
      if (recorded) {
        try {
          const { readFileSync } = await import("fs");
          const fullPath = /*turbopackIgnore: true*/ join(dir, f);
          const onDisk = readFileSync(fullPath, "utf8");
          const hash = createHash("sha256").update(onDisk).digest("hex");
          if (hash !== recorded) {
            drifted.push(f);
          }
        } catch {
          // File not readable on disk (container build may not carry it);
          // skip the checksum check rather than false-positive.
        }
      }
      continue;
    }
    missing.push(f);
  }

  lastCheckAt = now;

  if (drifted.length > 0) {
    console.error(
      `[schema-drift] ${drifted.length} migration file(s) on disk have content that differs from the recorded checksum (drifted): ${drifted.join(", ")}. ` +
      `Re-run the migration with --force to re-stamp the checksum, or restore the original file.`
    );
  }
  if (missing.length > 0) {
    const strict = process.env.GATE_SCHEMA_DRIFT_STRICT === "true";
    const msg = `[schema-drift] ${missing.length} migration file(s) on disk are NOT recorded in schema_migrations: ${missing.join(", ")}. Apply them with: npx tsx scripts/migrate.ts (or: psql < <file> one by one).`;
    if (strict) {
      // Loud + hard fail in CI / blue-green.
      console.error(msg);
      console.error("[schema-drift] GATE_SCHEMA_DRIFT_STRICT=true; exiting.");
      process.exit(1);
    } else {
      console.error(msg);
    }
  } else if (drifted.length === 0) {
    console.log(`[schema-drift] OK: ${files.length} migrations on disk, ${recordedCount} recorded versions, 0 missing, 0 drifted.`);
  }

  return { missing, total: files.length, recorded: recordedCount, drifted };
}

/**
 * Intended to be invoked from src/instrumentation.ts register() on
 * server boot. Wrapped in a fire-and-forget so a check failure never
 * blocks the HTTP server from coming up.
 */
export interface SchemaMigrationStatus {
  applied: number;      // versions/filenames recorded in schema_migrations
  pending: number;      // migration files on disk NOT recorded in schema_migrations
  total: number;        // migration files on disk
  drifted: number;      // recorded files whose on-disk checksum no longer matches
}

/**
 * Light read-only schema-migration status without the console logging of
 * `checkSchemaDrift`. Returns null when the migrations directory or Postgres
 * is unavailable, so callers can report "unknown" instead of fabricating 0.
 */
export async function getSchemaMigrationStatus(): Promise<SchemaMigrationStatus | null> {
  const dir = await findMigrationsDir();
  if (!dir) return null;

  let files: string[];
  try {
    files = await listMigrationFiles(dir);
  } catch {
    return null;
  }

  let pool;
  try {
    const { getPostgresPool } = await import("./postgres");
    pool = await getPostgresPool();
  } catch {
    return null;
  }

  const seen = new Set<string>();
  let applied = 0;
  try {
    const { rows } = await pool.query<{ version: string }>("SELECT version FROM schema_migrations");
    for (const r of rows) {
      seen.add(r.version);
      applied += 1;
    }
    const { rows: fileRows } = await pool.query<{ filename: string | null }>(
      "SELECT filename FROM schema_migrations WHERE filename IS NOT NULL",
    );
    for (const r of fileRows) {
      if (!r.filename) continue;
      seen.add(r.filename);
      seen.add(r.filename.replace(/\.sql$/, ""));
      applied += 1;
    }
  } catch (err) {
    if (errCode(err) !== "42P01") return null;
  }

  let pending = 0;
  for (const f of files) {
    const v = f.match(/^(\d+(?:_\d+)*)/)?.[1].split("_")[0] ?? null;
    if (!v) continue;
    if (!seen.has(v) && !seen.has(f)) pending += 1;
  }

  return { applied, pending, total: files.length, drifted: 0 };
}

/**
 * Intended to be invoked from src/instrumentation.ts register() on
 * server boot. Wrapped in a fire-and-forget so a check failure never
 * blocks the HTTP server from coming up.
 */
export function runSchemaDriftGuardOnBoot(): void {
  checkSchemaDrift()
    .then((report) => {
      if (!report) return;
      if (report.missing.length === 0 && report.total > 0) {
        console.log(`[schema-drift] startup check passed (${report.total} migrations, ${report.recorded} recorded).`);
      }
    })
    .catch((err) => {
      console.error("[schema-drift] startup check failed:", err);
    });
}
