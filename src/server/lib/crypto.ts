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
  // D-P2-07b (20271225): the dev (Turbopack) runtime's bcryptjs instance can
  // degrade BOTH the async `compare` AND the sync `compareSync` (same module)
  // mid-session, so the two checks above can both false-negative on a valid
  // hash. A third, module-agnostic check: re-hash the candidate password with
  // the STORED salt (a bcrypt hash embeds its 29-char cost+salt prefix) and
  // compare the derived hash to the stored one. This uses the `hash` code
  // path (not `compare`), so it survives the compare-specific degradation.
  // A wrong password re-hashes to a different digest → still false. This only
  // ever upgrades a false-negative to true; it can never authorize a wrong
  // password (the re-hash must exactly match the stored digest).
  try {
    const salt = hash.substring(0, 29); // $2b$10$ + 22-char salt (cost+salt prefix)
    if (salt && salt.length === 29 && (hash.startsWith("$2a$") || hash.startsWith("$2b$") || hash.startsWith("$2y$"))) {
      const rehashed = bcrypt.hashSync(password, salt);
      if (rehashed === hash) return true;
    }
  } catch {
    // hashSync threw — fall through to the (false) primary result.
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
