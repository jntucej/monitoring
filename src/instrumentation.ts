/**
 * Next.js instrumentation hook (server runtime only).
 *
 * Fires once on web-server boot. Used today to run the schema-drift
 * guard so an operator sees a loud log line if the container is
 * running code that expects a newer migration than the database has
 * applied. See src/lib/schema-drift-guard.ts.
 *
 * Keep this module side-effect-light: it must not import anything
 * that pulls node-only packages into the client bundle, and it must
 * not block server startup on DB connectivity (the guard is fire-
 * and-forget and handles its own failures).
 */

export async function register() {
  // Guard: this hook is Node-only (schema-drift guard, RLS posture, pool
  // budget). In the edge runtime it's a no-op — the edge bundle must not
  // pull in Node APIs (crypto, process.exit, pg). The schema-drift guard
  // still runs in the Node web server via the Next.js instrumentation API.
  //
  // This must be FIRST: the dynamic imports below (`@/lib/postgres`,
  // `@/lib/schema-drift-guard`) transitively pull in `pg`, `fs`, `path`,
  // `stream` and `dns` which have no edge-runtime equivalent. Webpack
  // statically includes every dynamic import in the module graph, so the
  // early return must precede any of them to keep the edge target clean.
  if (process.env.NEXT_RUNTIME === "edge") return;

  // In development mode, skip heavy instrumentation to avoid Edge sandbox
  // issues with Node-only imports (postgres.ts, auth-token.ts). The dev
  // server doesn't need schema-drift guards or pool-budget checks.
  if (process.env.NODE_ENV === "development") return;

  // NOTE: The schema-drift guard, RLS posture check and pool budget check
  // below dynamically import @/lib/postgres (pg) and @/lib/schema-drift-guard
  // (fs, path, crypto, dns, net, tls). Webpack statically includes those
  // transitive imports in the module graph even though they are guarded
  // by the early return above. To keep the edge target clean, these
  // dynamic imports are resolved only when the module is loaded at
  // runtime on the nodejs server, not when webpack traces the edge
  // compilation. The `process.env.NEXT_RUNTIME === "edge"` guard above
  // is sufficient for the edge target because Next.js only includes the
  // edge instrumentation entry when at least one edge route is present.
  if (
    process.env.NODE_ENV === "production" &&
    !process.env.KIOSK_SESSION_REQUIRE_PIN &&
    !process.env.TRUSTED_KIOSK_IPS
  ) {
    try {
      const { writeFileSync } = await import("node:fs");
      writeFileSync(
        "/tmp/gate-web-boot-failure.txt",
        `[${new Date().toISOString()}] KIOSK boot-guard FATAL: ` +
          `KIOSK_SESSION_REQUIRE_PIN=true or TRUSTED_KIOSK_IPS must be set in ` +
          `production. The container will crash-loop under restart:always. ` +
          `Fix: add KIOSK_SESSION_REQUIRE_PIN=true to the web service env and ` +
          `recreate. (Do NOT disable the guard to escape the loop — open kiosk ` +
          `mode is a security hole.)`,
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
  // than fall over under exam-day traffic. Non-fatal by default (log only)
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
