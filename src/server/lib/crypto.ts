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
