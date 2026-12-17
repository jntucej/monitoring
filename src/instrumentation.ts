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
 *
 * The Node-only boot checks (kiosk guard, schema-drift, RLS posture,
 * pool budget) live in `instrumentation-node-checks.ts` so the edge
 * target's webpack module graph never traces `pg`/`fs`/`path`/`dns`
 * /`net`/`tls`. This module only dynamically imports that sibling —
 * and only after the runtime guards below have ruled out edge/dev,
 * so the edge build does not include it in its module graph.
 */

export async function register() {
  // Guard: this hook is Node-only (schema-drift guard, RLS posture, pool
  // budget). In the edge runtime it's a no-op — the edge bundle must not
  // pull in Node APIs (crypto, process.exit, pg). The schema-drift guard
  // still runs in the Node web server via the Next.js instrumentation API.
  if (process.env.NEXT_RUNTIME === "edge") return;

  // In development mode, skip heavy instrumentation to avoid Edge sandbox
  // issues with Node-only imports (postgres.ts, auth-token.ts). The dev
  // server doesn't need schema-drift guards or pool-budget checks.
  if (process.env.NODE_ENV === "development") return;

  // All Node-only boot checks (kiosk guard, schema-drift, RLS posture,
  // pool budget) are isolated in instrumentation-node-checks.ts so the
  // edge target's webpack module graph does not statically include
  // `pg`/`fs`/`path`/`stream` in the *middleware* edge bundle.
  //
  // Physical file isolation is the edge-trace barrier. No webpackIgnore
  // is used: with webpackIgnore the specifier becomes an opaque runtime
  // string, so webpack never emits the sibling into the standalone output
  // and Node's import() fails at boot ("Cannot find module
  // /app/.next/server/instrumentation-node-checks").
  //
  // Specifier is relative ("./instrumentation-node-checks"), not the
  // "@/lib/..." alias: Next's standalone output emits no alias resolver
  // into .next/server/, so "@/" has no Node.js runtime equivalent there,
  // whereas the relative path lands in the exact emitted sibling
  // (.next/server/instrumentation-node-checks.js). The edge runtime
  // returns before reaching this import, so the edge bundle is unaffected
  // — the physical module isolation above is what keeps it clean.
  const { runNodeBootChecks } = await import("./instrumentation-node-checks");
  await runNodeBootChecks();
}
