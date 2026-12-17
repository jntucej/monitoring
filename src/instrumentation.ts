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

// Static top-level import of the Node-only boot checks. The edge build
// must NOT execute any of this code — register() below early-returns
// when NEXT_RUNTIME === "edge". This import is safe in the edge bundle
// because:
//   - instrumentation-node-checks.ts has zero top-level side effects
//     (its only top-level import is `node:fs`, externalized for edge).
//   - All Node-only dynamic imports (pg, fs/promises, path, crypto,
//     schema-drift-guard, rls-posture-guard, lib/postgres) are inside
//     async function bodies and are never reached on the edge target.
//
// On the Node server, Next's standalone output emits a colocated
// `.next/server/instrumentation-node-checks.js` chunk for this static
// import (standard webpack dynamic-chunk emission — no webpackIgnore
// needed, unlike the previously-broken af26f06be approach that used
// `/* webpackIgnore: true */` which prevented the chunk from being
// emitted and caused "Cannot find module" 500s at boot).
//
// The edge target is kept clean by the webpack externals added in
// next.config.mjs (externalize pg + Node builtins so the edge module
// graph never tries to trace/resolve Node-only packages).
import { runNodeBootChecks } from "./instrumentation-node-checks";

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
  // pool budget) are isolated in instrumentation-node-checks.ts. The
  // static top-level import at the head of this file makes webpack emit
  // a colocated .next/server/instrumentation-node-checks.js chunk in the
  // standalone output; the edge externals in next.config.mjs keep the
  // edge target from tracing the Node-only packages this module pulls.
  //
  // On the edge target the guard above has already returned, so this
  // call is never reached — but the top-level `node:fs` import inside
  // instrumentation-node-checks.ts is externalized for the edge build
  // and therefore never executed either.
  await runNodeBootChecks();
}
