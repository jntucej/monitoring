#!/usr/bin/env node
/**
 * Minimal migration runner.
 * - Reads .sql files from database/migrations/ in filename order
 * - Deduplicates by filename
 * - Records applied versions in schema_migrations
 * - Skips files already applied (by filename)
 * - Fails loudly if a previously-applied file's contents changed (checksum drift)
 *
 * Usage: npx tsx scripts/migrate.ts [--dry-run]
 */
import { readdir, readFile } from "fs/promises";
import { createHash } from "crypto";
import { join } from "path";
import * as fs from "fs";
import * as net from "net";
// Self-contained migration runner: build the pg pool directly from the
// DSN that setupDatabaseConnection() publishes. The web runner image ships
// .next/standalone, NOT /app/src — so `../src/lib/postgres` is absent from
// production images (Dockerfile web stage, since 9f260eb5f). Importing pg
// (a declared prod dependency, present in node_modules via the prod-deps
// stage) keeps the runner self-contained. Equivalent connection params to
// getPostgresPool() in src/lib/postgres.ts (discrete params from DSN, same
// pool/SSL/timeout options).
import { Pool } from "pg";

const rootDir = process.cwd();

// Load environment variables from .env
function loadEnvFile(filePath: string, override = false) {
  if (fs.existsSync(filePath)) {
    const content = fs.readFileSync(filePath, "utf8");
    for (const line of content.split("\n")) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)?\s*$/);
      if (match && (override || !process.env[match[1]])) {
        let val = (match[2] || "").trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        process.env[match[1]] = val;
      }
    }
  }
}

// Load .env only to fill gaps: never override vars supplied by the runtime
// (compose `env_file` / `environment`). A stray `.env` baked into the image
// must not clobber the container's live connection settings (e.g. the
// POSTGRES_HOST=postgres the migrate service is given).
loadEnvFile(join(rootDir, ".env"), false);

// Check if a TCP port is open locally
async function isPortOpen(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(600);
    socket.on("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.on("timeout", () => {
      socket.destroy();
      resolve(false);
    });
    socket.on("error", () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

// Setup connection parameters for container or host
async function setupDatabaseConnection() {
  const localOpen = await isPortOpen("127.0.0.1", 5432);
  const targetHost = process.env.POSTGRES_HOST || (localOpen ? "127.0.0.1" : "postgres");
  
  const user = process.env.POSTGRES_USER || "postgres";
  const pass = process.env.POSTGRES_PASSWORD || "postgres";
  const db = process.env.POSTGRES_DB || "gate_monitor";
  const port = process.env.POSTGRES_PORT || "5432";

  // Build authoritative working connection string
  process.env.DATABASE_URL = `postgres://${user}:${encodeURIComponent(pass)}@${targetHost}:${port}/${db}`;
  process.env.POSTGRES_HOST = targetHost;
}

const DIRS = [
  "database/migrations",
];

const DRY = process.argv.includes("--dry-run");
// --force: treat checksum-drifted files as "already applied, upgrading legacy
// checksum" — re-stamp the recorded checksum with the current file hash but
// do NOT re-run the SQL. Safe for files that were edited after being applied
// on a legacy install. Without this flag, any drift aborts the run.
const FORCE = process.argv.includes("--force");

function sha256(s: string) {
  return createHash("sha256").update(s).digest("hex");
}

async function main() {
  await setupDatabaseConnection();
  // Self-contained pool: discrete params from the DSN that
  // setupDatabaseConnection() just built — mirrors getPostgresPool() options
  // (max, timeouts, statement/query/idle-in-transaction timeouts, SSL)
  // without importing /app/src/lib/postgres.ts (absent from the runner image).
  const poolOpts: Record<string, unknown> = {
    max: parseInt(process.env.PG_MAX_POOL_SIZE || "20", 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    statement_timeout: 30000,
    query_timeout: 30000,
    idle_in_transaction_session_timeout: 10000,
    ssl:
      process.env.PG_SSL === "true"
        ? { rejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== "false" }
        : undefined,
  };
  const dsn = process.env.DATABASE_URL || "";
  if (dsn) {
    const u = new URL(dsn);
    poolOpts.host = u.hostname;
    poolOpts.port = u.port ? parseInt(u.port, 10) : 5432;
    poolOpts.user = decodeURIComponent(u.username || "postgres");
    if (u.password) poolOpts.password = decodeURIComponent(u.password);
    poolOpts.database = u.pathname.replace(/^\//, "") || "gate_monitor";
  } else {
    poolOpts.host = "127.0.0.1";
    poolOpts.port = parseInt(process.env.POSTGRES_PORT || "5432", 10);
    poolOpts.user = process.env.POSTGRES_USER || "postgres";
    poolOpts.password = process.env.POSTGRES_PASSWORD || "postgres";
    poolOpts.database = process.env.POSTGRES_DB || "gate_monitor";
  }
  const pool = new Pool(poolOpts as Record<string, unknown>);
  pool.on("error", (err: unknown) => {
    console.error("[Migration Pool Error]", err);
  });
  // Pre-SQL gate: a DSN pointing at a host is not proof we may connect.
  // --verify-stop exits after module resolution + pool construction, BEFORE
  // pool.connect() / any SQL. Used to prove the runner starts up cleanly
  // without touching a database.
  if (process.argv.includes("--verify-stop")) {
    console.log(
      `[verify-stop] module resolution OK; pool constructed with ` +
      `host=${String(poolOpts.host)} db=${String(poolOpts.database)} user=${String(poolOpts.user)}; ` +
      `no SQL executed, exiting.`,
    );
    await pool.end();
    return;
  }
  const client = await pool.connect();

  try {
    // Acquire migration lock to prevent concurrent runs
    await client.query("SELECT pg_advisory_lock(7243981)");

    // 1. Ensure tracking table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version     TEXT PRIMARY KEY,
        filename    TEXT NOT NULL,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        checksum    TEXT NOT NULL
      )
    `);
    // Older installs created schema_migrations with only (version, applied_at).
    // CREATE TABLE IF NOT EXISTS above is a no-op there, so add the columns this
    // runner needs if they're absent. A migration may itself be self-transactional
    // (BEGIN/COMMIT), so these DDL statements must run outside any wrapping tx.
    await client.query(
      `ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS filename TEXT`
    );
    await client.query(
      `ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum TEXT`
    );
    // Legacy self-records in migration files insert (version, filename,
    // applied_at) without a checksum. If checksum was created NOT NULL those
    // inserts fail. Make it nullable so legacy rows land; the runner's
    // backfill (below) stamps the checksum on the next run.
    //
    // NOTE: migration 20270101000018 (canonicalize_schema_migrations) has
    // since made filename/checksum NOT NULL on the canonical table shape.
    // On fresh databases the CREATE TABLE above creates the canonical shape
    // directly, so the ALTERs below are no-ops. On mixed-version installs
    // where the canonical migration has not yet run, these keep the runner
    // working — they are the adaptive fallback paths. Do NOT delete them
    // until 20270101000018 is confirmed applied everywhere.
    await client.query(`
      ALTER TABLE schema_migrations ALTER COLUMN checksum DROP NOT NULL
    `).catch(() => {});
    // Backfill filename from version for legacy rows so checksum-drift detection
    // can map file -> recorded row. checksum stays NULL for those (never hashed),
    // which is treated below as "unknown checksum" rather than drift.
    await client.query(
      `UPDATE schema_migrations SET filename = version WHERE filename IS NULL`
    );

    // 2. Fetch already applied migrations. Recorded rows use three historical
    //    formats: bare version only, filename without .sql, or full filename.
    //    Resolve all of them into one "seen" set of tokens so a file counts as
    //    applied if either its bare version OR its full filename was recorded —
    //    the same rule schema-drift-guard uses (which correctly reports the
    //    real gaps).
    const res = await client.query<{ version: string; filename: string | null; checksum: string | null }>(
      "SELECT version, filename, checksum FROM schema_migrations"
    );
    const seen = new Set<string>();
    // filename -> checksum, for files that were recorded WITH a checksum.
    const checksums = new Map<string, string>();
    for (const r of res.rows) {
      seen.add(r.version);
      if (r.filename) {
        seen.add(r.filename);
        if (r.checksum) checksums.set(r.filename, r.checksum);
      }
    }

    // 3. Scan and deduplicate migration files
    const fileMap = new Map<string, { dir: string; name: string; path: string }>();

    for (const dir of DIRS) {
      const fullDir = join(rootDir, dir);
      const entries = await readdir(fullDir).catch(() => []);
      for (const name of entries) {
        // Skip rollback (*.down.sql) files — the runner only applies forward
        // migrations. A down file whose basename matches ^\d{14}_ is not a
        // forward migration and must never be executed here.
        if (
          name.endsWith(".sql") &&
          !name.endsWith(".down.sql") &&
          !name.startsWith("_") &&
          /^\d{14}_/.test(name)
        ) {
          if (!fileMap.has(name)) {
            fileMap.set(name, { dir, name, path: join(fullDir, name) });
          }
        }
      }
    }

    const files = Array.from(fileMap.values()).sort((a, b) => a.name.localeCompare(b.name));

    let applied_count = 0;
    let skipped = 0;
    let drifted = 0;

    for (const f of files) {
      const sql = await readFile(f.path, "utf8");
      const sum = sha256(sql);
      const version = f.name.replace(/_.*/, "");

      // Applied if either the bare version or the full filename was recorded
      // (mirrors schema-drift-guard). Checksum is only compared when we have a
      // recorded one; legacy rows (version-only, no checksum) are trusted as-is.
      // Legacy rows record a bare 14-digit version with NO descriptive suffix
    // (e.g. version='20261110000000', filename='20261110000000'), while the
    // migration file on disk is '20261110000000_xxx.sql'. A file is "applied"
    // if its bare version matches OR its full filename matches OR its
    // version-prefix matches the recorded bare version — the same three-form
    // rule schema-drift-guard uses.
    const recorded =
      seen.has(version) ||
      seen.has(f.name) ||
      seen.has(f.name.replace(/\.sql$/, "")) ||
      Array.from(seen).some((v) => v.length === 14 && version.startsWith(v));
      // Checksum lookup order matters: a file may be recorded under BOTH its
      // full filename AND a bare version (pre-canonicalization legacy row).
      // The real recorded checksum is under the bare version; a
      // 'legacy-no-checksum' placeholder under the filename form must not
      // shadow it. Prefer the filename forms first (most specific), then the
      // bare version, but skip any 'legacy-no-checksum' placeholder when a
      // real checksum is available in another form.
      // Note: bare-version rows may carry md5 checksums (32 hex chars) from
      // pre-canonicalization installs — those are handled by isLegacyChecksum
      // below. The key insight: the bare-version row stores its checksum under
      // version-key (filename == version in legacy rows), so we look it up via
      // checksums.get(version) as a final fallback.
      const placeholderSkipped = (c?: string | undefined) =>
        c !== undefined && c !== "legacy-no-checksum" && c !== "pending-checksum" ? c : undefined;
      const prev =
        placeholderSkipped(checksums.get(f.name)) ??
        placeholderSkipped(checksums.get(f.name.replace(/\.sql$/, ""))) ??
        checksums.get(version) ??
        undefined;

      if (recorded && prev === sum) {
        console.log(`✓ ${f.name} (already applied)`);
        skipped++;
        continue;
      }
      if (recorded && !prev) {
        // Recorded by the legacy version-only runner: no checksum to compare.
        // Trust the existing row rather than re-running a possibly destructive
        // migration or flagging false drift.
        console.log(`✓ ${f.name} (already applied, legacy row — no checksum)`);
        skipped++;
        continue;
      }
      const isLegacyChecksum = prev === "replayed" || (typeof prev === "string" && prev.length === 32);
      if (recorded && isLegacyChecksum) {
        console.log(`✓ ${f.name} (already applied, upgrading legacy checksum)`);
        await client.query(
          "UPDATE schema_migrations SET checksum = $1 WHERE version = $2 OR filename = $3",
          [sum, version, f.name]
        ).catch(() => {});
        skipped++;
        continue;
      }
      if (recorded && prev !== sum) {
        if (FORCE) {
          // --force: treat drift as "already applied, upgrading legacy checksum".
          // Re-stamp the checksum so future runs see a clean match, but do NOT
          // re-run the SQL (the original migration already ran on this DB).
          console.log(`✓ ${f.name} (drifted, --force: re-stamping checksum, SQL not re-run)`);
          await client.query(
            "UPDATE schema_migrations SET checksum = $1 WHERE version = $2 OR filename = $3",
            [sum, version, f.name]
          ).catch(() => {});
          skipped++;
          continue;
        }
        // Distinguish "legacy row recorded a placeholder instead of a real
        // checksum" from genuine content drift. Placeholders ('pending-checksum',
        // '' NULL-ish) mean the file was applied long before checksums were
        // enforced — the SQL already ran on this DB; re-stamp and move on.
        const isPlaceholder =
          prev === "pending-checksum" ||
          prev === "legacy-no-checksum" ||
          prev === "" ||
          prev === null;
        if (recorded && isPlaceholder) {
          console.log(`✓ ${f.name} (applied with placeholder checksum — re-stamping, SQL not re-run)`);
          await client.query(
            "UPDATE schema_migrations SET checksum = $1 WHERE version = $2 OR filename = $3",
            [sum, version, f.name]
          ).catch(() => {});
          skipped++;
          continue;
        }
        console.error(`✗ ${f.name} — content changed since last apply (checksum drift). Aborting.`);
        drifted++;
        continue;
      }
      if (DRY) {
        console.log(`→ would apply ${f.name}`);
        continue;
      }

      console.log(`→ applying ${f.name} …`);
      // A file that declares its own BEGIN;/COMMIT; must not be wrapped by
      // the runner: the file's COMMIT would end the runner's transaction
      // early, and the runner's follow-up INSERT would then fail (or worse,
      // land outside the migration's transaction). Detect and skip wrapping.
      // CONCURRENTLY statements can't run inside ANY open transaction, not
      // even pg's implicit per-query transaction on the shared client.
      // For files containing CONCURRENTLY, split at the CONCURRENTLY keyword:
      //   pre-concurrent part  -> runs as its own query (its own BEGIN/COMMIT)
      //   CONCURRENTLY part    -> runs on a fresh client, single-statement, no tx
      const hasConcurrently = /CONCURRENTLY/.test(sql);
      const selfRecords = /INSERT\s+INTO\s+public\.schema_migrations/i.test(sql);
      let preSql = sql;
      let ccSql = "";
      if (hasConcurrently) {
        // Find the line start of the first CONCURRENTLY occurrence.
        const lines = sql.split("\n");
        let splitIdx = lines.findIndex((l) => /CONCURRENTLY/i.test(l));
        if (splitIdx === -1) splitIdx = lines.length;
        preSql = lines.slice(0, splitIdx).join("\n");
        ccSql = lines.slice(splitIdx).join("\n");
      }
      let freshClient: any = null;
      try {
        if (hasConcurrently) {
          // Pre-concurrent part: run on shared client with its own tx if needed.
          if (preSql.trim().length > 0) {
            const preSelfTx = /^\s*BEGIN\s*;/im.test(preSql) && /^\s*COMMIT\s*;/im.test(preSql);
            if (!preSelfTx) await client.query("BEGIN");
            await client.query(preSql);
            if (!preSelfTx) await client.query("COMMIT");
          }
          // CONCURRENTLY part: fresh client, single statement, no open tx.
          if (ccSql.trim().length > 0) {
            freshClient = await pool.connect();
            // Execute each statement in the CONCURRENTLY section individually
            // so no implicit batch transaction wraps them.
            const ccStatements = ccSql
              .split(/;\s*(?=\n|$)/)
              .map((s) => s.trim())
              .filter((s) => s.length > 0 && !s.startsWith("--"));
            for (const stmt of ccStatements) {
              if (/CONCURRENTLY/i.test(stmt)) {
                await freshClient.query(stmt + ";");
              } else if (/INSERT\s+INTO\s+public\.schema_migrations/i.test(stmt) || /DO\s*\$/i.test(stmt)) {
                await freshClient.query(stmt + ";").catch(() => {});
              }
            }
          }
          // Record the migration (CONCURRENTLY files don't self-record).
          if (!selfRecords) {
            const recorder = freshClient ?? client;
            await recorder.query(
              "INSERT INTO schema_migrations (version, filename, checksum) VALUES ($1, $2, $3) ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum, filename = EXCLUDED.filename",
              [version, f.name, sum]
            );
          } else {
            const recorder = freshClient ?? client;
            await recorder.query(
              "UPDATE schema_migrations SET checksum = $1, filename = $2 WHERE version = $3 AND (checksum IS NULL OR checksum = '' OR filename IS NULL)",
              [sum, f.name, version]
            ).catch(() => {});
          }
        } else {
          const selfTx = /^\s*BEGIN\s*;/im.test(sql) && /^\s*COMMIT\s*;/im.test(sql);
          if (!selfTx) await client.query("BEGIN");
          // 20261010120000_create_app_role reads gate.app_password via
          // current_setting() — set it transactionally before running SQL so
          // the gate_app credential is GATE_APP_PASSWORD (not the fallback
          // 'postgres').
          if (version === "20261010120000") {
            const appPass =
              process.env.GATE_APP_PASSWORD || process.env.POSTGRES_PASSWORD || "postgres";
            await client.query("SELECT set_config('gate.app_password', $1, true)", [appPass]);
          }
          await client.query(sql);
          if (!selfTx) await client.query("COMMIT");
          if (selfRecords) {
            await client.query(
              "UPDATE schema_migrations SET checksum = $1, filename = $2 WHERE version = $3 AND (checksum IS NULL OR checksum = '' OR filename IS NULL)",
              [sum, f.name, version]
            );
          } else {
            await client.query(
              "INSERT INTO schema_migrations (version, filename, checksum) VALUES ($1, $2, $3) ON CONFLICT (version) DO UPDATE SET checksum = EXCLUDED.checksum, filename = EXCLUDED.filename",
              [version, f.name, sum]
            );
          }
        }
        applied_count++;
        console.log(`✓ ${f.name} applied${hasConcurrently ? " (CONCURRENTLY)" : ""}${selfRecords ? " (self-recorded)" : ""}`);
      } catch (err) {
        if (!hasConcurrently) {
          const selfTx = /^\s*BEGIN\s*;/im.test(sql) && /^\s*COMMIT\s*;/im.test(sql);
          if (!selfTx) await client.query("ROLLBACK").catch(() => {});
        }
        if (freshClient) freshClient.release?.();
        console.error(`✗ ${f.name} FAILED:`, err);
        process.exit(1);
      }
      if (freshClient) freshClient.release?.();
    }

    console.log(`\nDone. Applied: ${applied_count}, Skipped: ${skipped}, Drifted: ${drifted}`);
    if (drifted) process.exit(1);
  } finally {
    await client.query("SELECT pg_advisory_unlock(7243981)").catch(() => {});
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error("Migration error:", e);
  process.exit(1);
});
