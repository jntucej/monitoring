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
  // pool budget) are isolated in a separate module so the edge target's
  // webpack module graph does not statically include `pg`/`fs`/`path`
  // /`stream` in the *middleware* edge bundle.
  //
  // `webpackIgnore` stops webpack from statically resolving this import
  // into the edge bundle (where `pg`/`fs`/`path`/`stream` have no
  // equivalent). The specifier is relative (`./instrumentation-node-checks`)
  // rather than the `@/` alias so that Node's runtime `import()` can
  // resolve it: the emitted sibling chunk lives in the same
  // `.next/server/chunks/` directory as the instrumentation chunk, and
  // `@/` is a TypeScript path alias that has no Node.js runtime
  // equivalent. On the edge runtime the guard above returns first, so
  // the import never executes.
  // Specifier carries the ".js" extension so Node's runtime import()
  // resolves the exact emitted sibling file in .next/standalone/.next/
  // server/. The Dockerfile builder stage bundles instrumentation-
  // node-checks.ts (with its @/lib/* deps) to that path via esbuild,
  // because webpackIgnore prevents webpack from emitting it. The edge
  // target early-returns above, so this string is never executed there.
  const { runNodeBootChecks } = await import(
    /* webpackIgnore: true */ "./instrumentation-node-checks.js"
  );
  await runNodeBootChecks();
}
