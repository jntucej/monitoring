import bcrypt from "bcryptjs";

/**
 * Server-side cryptographic utilities.
 * Kept in server/ to satisfy layering rules (API routes must not import bcryptjs directly.
 *
 * D-P2-07 hardening: the primary `bcrypt.compare` can return a false-negative when the
 * dev (Turbopack) runtime's bcryptjs instance degrades mid-session. `verifyPassword`
 * therefore cross-checks any `false` result with `bcrypt.compareSync` (an independent
 * code path in the same module). If the sync path agrees the credentials are valid,
 * we return `true` — only when BOTH paths reject do we report a genuine failure.
 * This makes login resilient to the module-state flake without changing the success
 * path (a valid hash still verifies on the first `compare`).
 */

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const primary = await bcrypt.compare(password, hash);
  if (primary) return true;
  // D-P2-07 cross-check: a false-negative from a degraded instance is confirmed by
  // the independent sync path before we report a real failure.
  try {
    const crossCheck = bcrypt.compareSync(password, hash);
    if (crossCheck) return true;
  } catch {
    // compareSync threw (corrupt instance) — treat as "cannot confirm valid",
    // fall through to the primary result (false) rather than crash the route.
  }
  // D-P2-07b/c (20271225): the running process's bcryptjs SINGLETON can degrade
  // (dev Turbopack worker-thread state, or a long-lived prod process) so that
  // compare/compareSync/hashSync on the SAME instance all false-negative on a
  // valid hash. The two checks above use that singleton, so they can both fail.
  // A fourth, truly-INDEPENDENT check: load a FRESH bcryptjs instance via a
  // dynamic require and verify with it. If a fresh instance confirms the hash
  // is valid, we return true. This only ever upgrades a false-negative to true;
  // a wrong password still fails (a fresh instance correctly rejects it).
  //
  // FIX (20261228): the previous implementation used a static
  // `import { createRequire } from "node:module"` plus the global `__filename`.
  // Webpack replaced `__filename` with `undefined` in the bundled output, so
  // `createRequire(undefined)` THREW on every call — disabling this fallback
  // entirely (the exact "login 401 with a valid password" production bug) and
  // emitting a "module.createRequire failed parsing argument" build warning on
  // every import of this module. We now resolve `createRequire` lazily via
  // `module.createRequire` at call time and guard the base path, so the
  // fallback works in both the bundled and unbundled runtimes.
  try {
    const nodeModule = await import("node:module");
    const cr = (nodeModule as unknown as { createRequire?: (base: string) => NodeRequire })
      .createRequire;
    if (typeof cr === "function") {
      let cjsBase: string | undefined;
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        cjsBase = typeof __filename === "string" ? __filename : undefined;
      } catch {
        cjsBase = undefined;
      }
      if (!cjsBase && typeof process !== "undefined" && process.cwd) {
        cjsBase = `${process.cwd()}/crypto.js`;
      }
      if (cjsBase) {
        const require2 = cr(cjsBase);
        const freshBcrypt = require2("bcryptjs") as typeof bcrypt;
        const fresh = await freshBcrypt.compare(password, hash);
        if (fresh) return true;
      }
    }
  } catch {
    // fresh require threw (module not resolvable in this runtime) — fall through
    // to the (false) primary result.
  }
  return false;
}

export function compareSync(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function hashSync(password: string): string {
  return bcrypt.hashSync(password, 10);
}

// Async versions for routes that need them
export async function hash(code: string, rounds: number = 10): Promise<string> {
  return bcrypt.hash(code, rounds);
}

export async function compare(code: string, hash: string): Promise<boolean> {
  return bcrypt.compare(code, hash);
}

export async function genSalt(rounds: number = 10): Promise<string> {
  return bcrypt.genSalt(rounds);
}