// src/lib/kill-switch.ts
// Batch I5: application-layer automation kill switches.
//
// Reads the automation_controls table (one row per autonomous subsystem)
// with a short in-memory cache so a hot path (e.g. every LLM call) does
// not hit Postgres on each request.
//
// Fail-open on DB errors: if Postgres is down the app should keep
// working rather than take the LLM / SMS / email paths offline. A dead
// DB is itself a SEV-2 that the Prometheus postgres_health alert catches.
//
// Fail-open on unknown switch name: a new switch added by a migration
// that this build does not know about should not block the subsystem.

import { query } from "@/lib/postgres";

const cache = new Map<string, { enabled: boolean; at: number; known?: boolean }>();
const TTL_MS = 15_000;

export async function isAutomationEnabled(name: string): Promise<boolean> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.enabled;

  let enabled = true;
  try {
    const { rows } = await query<{ enabled: boolean }>(
      "SELECT enabled FROM public.automation_controls WHERE name = $1",
      [name],
    );
    // Unknown name → assume on (fail-open for forward compatibility).
    enabled = rows[0]?.enabled ?? true;
  } catch {
    // DB unreachable → keep the last-known value if we have one, else on.
    enabled = hit?.enabled ?? true;
  }
  cache.set(name, { enabled, at: Date.now() });
  return enabled;
}

export class KillSwitchDisabledError extends Error {
  constructor(
    public readonly name: string,
  ) {
    super(`automation '${name}' is disabled (kill switch)`);
    this.name = "KillSwitchDisabledError";
  }
}

/**
 * Blocks the caller when the named switch is off.
 * Throws KillSwitchDisabledError — callers should catch it and return a
 * 503 (or equivalent), not a 500.
 */
export async function requireEnabled(name: string): Promise<void> {
  if (!(await isAutomationEnabled(name))) {
    throw new KillSwitchDisabledError(name);
  }
}

/**
 * Fails CLOSED for new FEATURE flags (as opposed to kill switches):
 * an unknown control name is treated as DISABLED, so a feature is opt-in
 * only when an operator (or a shipped migration) explicitly enables it.
 * `isAutomationEnabled` fails open for unknown names on purpose (forward
 * compatibility for KILL switches — a dead feature must not block a known
 * subsystem), but the inverse is required for feature gates: before the
 * `20290105000000` migration inserts the explicit `enabled = FALSE` row,
 * `agent_minimal_exposure` must be OFF, not ON.
 *
 * Known control names (present in automation_controls) are always respected
 * verbatim — fail-closed applies ONLY to the "no row yet" case.
 */
export async function isFeatureEnabled(name: string): Promise<boolean> {
  const hit = cache.get(name);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.enabled && (hit.known ?? false);

  let enabled = false;
  let known = false;
  try {
    const { rows } = await query<{ enabled: boolean }>(
      "SELECT enabled FROM public.automation_controls WHERE name = $1",
      [name],
    );
    known = rows.length > 0;
    enabled = known ? !!rows[0].enabled : false; // fail closed when no row
  } catch {
    // DB unreachable → keep last-known value; default to OFF (fail closed).
    enabled = hit && hit.known ? hit.enabled : false;
    known = hit?.known ?? false;
  }
  cache.set(name, { enabled, at: Date.now(), known });
  return enabled;
}

/**
 * Test / dev helper: purge one entry (or all) so the next read hits PG.
 */
export function invalidateKillSwitchCache(name?: string): void {
  if (name) cache.delete(name);
  else cache.clear();
}
