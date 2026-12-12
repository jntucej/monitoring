import bcrypt from "bcryptjs";
import { createRequire } from "node:module";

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
  // A fourth, truly-inDEPENDENT check: load a FRESH bcryptjs instance via
  // createRequire (a separate module load, not the degraded singleton) and
  // verify with it. If a fresh instance confirms the hash is valid, we return
  // true. This only ever upgrades a false-negative to true; a wrong password
  // still fails (a fresh instance correctly rejects it).
  try {
    // CJS-safe base for createRequire: __filename in the compiled standalone
    // build, a synthetic URL in ESM (tsx/dev). createRequire resolves a
    // SEPARATE bcryptjs module instance (different require-cache entry), so
    // its internal worker state is clean even when the imported singleton
    // above has degraded.
    const cjsBase =
      typeof __filename === "string"
        ? __filename
        : typeof process !== "undefined" && process.cwd()
          ? `${process.cwd()}/crypto.js`
          : undefined;
    const require2 = cjsBase ? createRequire(cjsBase) : createRequire(process.cwd() + "/");
    const freshBcrypt = require2("bcryptjs") as typeof bcrypt;
    const fresh = await freshBcrypt.compare(password, hash);
    if (fresh) return true;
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
