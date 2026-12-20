/**
 * Node-server-only boot checks for the web container.
 *
 * This module is imported exclusively from the Node-runtime path of
 * `src/instrumentation.ts` (which early-returns before touching any
 * Node-only API when `NEXT_RUNTIME === "edge"`). Keeping the Node-only
 * imports (`pg` via `@/lib/postgres`, `fs`/`path`/`crypto`/`dns`/`net`
 * /`tls` via `@/lib/schema-drift-guard`) in this file — rather than in
 * `instrumentation.ts` itself — means the edge target's webpack module
 * graph never traces them. Webpack statically includes every dynamic
 * import in the module graph of the module it is tracing, so an early
 * runtime `return` guard does NOT stop it from bundling `pg` into the
 * edge target. Physical module isolation is what keeps the edge bundle
 * clean; the runtime guard only stops the code from *executing*.
 *
 * Never import anything from this module into the edge target.
 */

import { writeFileSync } from "node:fs";

export async function runNodeBootChecks(): Promise<void> {
  // Kiosk boot guard (Node server only). Fail closed in production if
  // kiosk is left in open mode without PIN or trusted IP restriction.
  // We keep the hard exit (open kiosk mode is a real security hole). But we
  // write a crash-loop marker FIRST so a future `restart: always` loop is
  // diagnosable — the operator (or a /api/health probe / monitoring scrape)
  // can see *why* the web container keeps dying instead of a silent spin.
  // The marker is best-effort; if even writing it fails, we still exit.
  if (
    process.env.NODE_ENV === "production" &&
    !process.env.KIOSK_SESSION_REQUIRE_PIN &&
    !process.env.TRUSTED_KIOSK_IPS
  ) {
    try {
      writeFileSync(
        "/tmp/gate-web-boot-failure.txt",
        `[${new Date().toISOString()}] KIOSK boot-guard FATAL: ` +
          `KIOSK_SESSION_REQUIRE_PIN=true or TRUSTED_KIOSK_IPS must be set in ` +
          `production. The container will crash-loop under restart:always. ` +
          `Fix: add KIOSK_SESSION_REQUIRE_PIN=true to the web service env and ` +
          `recreate. (Do NOT disable the guard to escape the loop — open kiosk ` +
          `mode is a real security hole.)`,
        "utf8",
      );
    } catch {
      /* marker is best-effort; the guard still exits below */
    }
    console.error(
      "FATAL: KIOSK_SESSION_REQUIRE_PIN=true or TRUSTED_KIOSK_IPS must be set in production to prevent open kiosk mode.",
    );
    process.exit(1);
  }

  const { runSchemaDriftGuardOnBoot } = await import("@/lib/schema-drift-guard");
  runSchemaDriftGuardOnBoot();

  // P1-9: RLS posture assertion. After 20261231000005 the intended posture is
  // NOBYPASSRLS on both postgres and gate_app so RLS policies are the active
  // defense-in-depth layer (a hybrid BYPASSRLS state silently zeroes app
  // reads). Detect a regression at boot and log it loudly.
  const { assertRlsPosture } = await import("@/lib/rls-posture-guard");
  assertRlsPosture();

  // P1-pool: fail-closed connection pool budget check. If the configured
  // per-replica pool size × replica count would exceed 80% of the server's
  // max_connections, a misconfigured deploy should refuse to start rather
  // than fail over under exam-day traffic. Non-fatal by default (log only)
  // so a single-replica dev box does not break; set GATE_POOL_STRICT=true
  // to make it a hard exit in CI / blue-green deploys.
  await checkPoolBudget();
}

async function checkPoolBudget(): Promise<void> {
  const { getPostgresPool } = await import("@/lib/postgres");
  const configuredMax = parseInt(process.env.PG_MAX_POOL_SIZE || "20", 10);
  const replicaCount = parseInt(process.env.REPLICA_COUNT || "1", 10);
  try {
    const pool = await getPostgresPool();
    const res = await pool.query("SHOW max_connections");
    const serverMax = parseInt(res.rows[0].max_connections, 10);
    const budget = Math.floor(serverMax * 0.8);
    if (configuredMax * replicaCount > budget) {
      const msg =
        `[pool-budget] OVER-PROVISIONED: PG_MAX_POOL_SIZE=${configuredMax} x ` +
        `REPLICA_COUNT=${replicaCount} = ${configuredMax * replicaCount} connections > ` +
        `budget ${budget} (max_connections=${serverMax} x 0.8). ` +
        `Lower PG_MAX_POOL_SIZE or raise max_connections.`;
      if (process.env.GATE_POOL_STRICT === "true") {
        console.error(msg);
        process.exit(1);
      }
      console.error(msg);
    } else {
      console.log(
        `[pool-budget] ok: ${configuredMax} x ${replicaCount} replicas = ` +
          `${configuredMax * replicaCount} <= budget ${budget} (max_connections=${serverMax})`
      );
    }
  } catch (err) {
    console.warn(
      "[pool-budget] check skipped (DB unreachable at boot):",
      (err as Error).message
    );
  }
}
