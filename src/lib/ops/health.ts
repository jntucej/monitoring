import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import { supabase, getSupabaseServiceClient } from "@/lib/dbClient";
import { getAuthSigningKey } from "@/lib/auth-token";

/**
 * Phase 6 — Separated health checks for CEJ Studio operational hardening.
 *
 * Three tiers (per the runbook):
 *   - /api/health/live   — Liveness: is the process alive? (no deps)
 *   - /api/health/ready  — Readiness: can it serve requests? (DB + auth)
 *   - /api/health/deps   — Dependency health: are required services up? (DB, redis, keycloak)
 *
 * None of these endpoints expose secrets, credentials, or sensitive infrastructure details.
 * All responses are machine-readable JSON with an explicit status code.
 */

export type HealthStatus = "healthy" | "degraded" | "unhealthy";

interface HealthResult {
  status: HealthStatus;
  checks: Record<string, { status: HealthStatus; latencyMs?: number; error?: string }>;
  timestamp: string;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

const REDACTED = "[REDACTED]";

function nowIso(): string {
  return new Date().toISOString();
}

function getDbClient() {
  try {
    return getSupabaseServiceClient();
  } catch {
    return supabase;
  }
}

async function timeMs<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const start = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - start };
}

/* ------------------------------------------------------------------ */
/* Liveness — process only, no dependencies                           */
/* ------------------------------------------------------------------ */

export async function checkLiveness(): Promise<HealthResult> {
  const uptime =
    typeof process !== "undefined" && process.uptime ? process.uptime() : 0;
  return {
    status: "healthy",
    checks: {
      process: {
        status: "healthy",
        latencyMs: 0,
        error: undefined,
      },
    },
    timestamp: nowIso(),
  };
}

/* ------------------------------------------------------------------ */
/* Readiness — DB + auth signing key                                  */
/* ------------------------------------------------------------------ */

export async function checkReadiness(): Promise<HealthResult> {
  const checks: HealthResult["checks"] = {};
  let overall: HealthStatus = "healthy";

  // Database connectivity (simple SELECT 1)
  try {
    const { ms } = await timeMs(async () => {
      const client = getDbClient();
      await client.from("users").select("id", { count: "exact", head: true }).limit(1);
    });
    checks.database = { status: "healthy", latencyMs: ms };
  } catch (error) {
    checks.database = {
      status: "unhealthy",
      error: String((error as Error)?.message ?? error),
    };
    overall = "unhealthy";
  }

  // Auth signing key availability
  try {
    const { ms } = await timeMs(async () => {
      getAuthSigningKey();
    });
    checks.auth = { status: "healthy", latencyMs: ms };
  } catch (error) {
    checks.auth = {
      status: "unhealthy",
      error: String((error as Error)?.message ?? error),
    };
    overall = "unhealthy";
  }

  return {
    status: overall,
    checks,
    timestamp: nowIso(),
  };
}

/* ------------------------------------------------------------------ */
/* Dependency health — DB, Redis, Keycloak                            */
/* ------------------------------------------------------------------ */

async function checkPostgres(): Promise<{
  status: HealthStatus;
  latencyMs?: number;
  error?: string;
}> {
  try {
    const { ms, value } = await timeMs(async () => {
      const { rows } = await query("SELECT 1 AS ok");
      return rows[0]?.ok === 1;
    });
    if (value) {
      return { status: "healthy", latencyMs: ms };
    }
    return { status: "unhealthy", error: "unexpected query result" };
  } catch (error) {
    return {
      status: "unhealthy",
      error: String((error as Error)?.message ?? error),
    };
  }
}

async function checkRedis(): Promise<{
  status: HealthStatus;
  latencyMs?: number;
  error?: string;
}> {
  const url = process.env.REDIS_URL || "redis://localhost:6379";
  try {
    const { createClient } = await import("redis");
    const client = createClient({ url });
    await client.connect();
    const { ms } = await timeMs(async () => {
      await client.ping();
    });
    await client.quit();
    return { status: "healthy", latencyMs: ms };
  } catch (error) {
    return {
      status: "unhealthy",
      error: String((error as Error)?.message ?? error),
    };
  }
}

async function checkKeycloak(): Promise<{
  status: HealthStatus;
  latencyMs?: number;
  error?: string;
}> {
  const issuer = process.env.KEYCLOAK_ISSUER;
  if (!issuer) {
    return { status: "healthy", error: undefined }; // not configured — not a dep
  }
  // Keycloak runs with KC_HOSTNAME_STRICT=true (KC_HOSTNAME=https://auth.ucej.in),
  // so it only answers requests carrying that Host header. Hitting the external
  // issuer URL would route through Caddy → Next.js (404, no Keycloak route).
  // Probe the master realm OIDC endpoint on the container directly (just a
  // connectivity check — core auth uses the app's own JWT via auth-token.ts,
  // Keycloak is SSO-only).
  try {
    const { ms } = await timeMs(async () => {
      const res = await fetch("http://gate_keycloak:8080/realms/master/.well-known/openid-configuration", {
        headers: { Host: "auth.ucej.in" },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    });
    return { status: "healthy", latencyMs: ms };
  } catch (error) {
    // Keycloak is SSO-only (not core auth — that's JWT via auth-token.ts),
    // so treat it as degraded rather than unhealthy when unreachable.
    return {
      status: "degraded",
      error: `Keycloak OIDC unreachable (SSO only, core auth unaffected): ${String(
        (error as Error)?.message ?? error,
      )}`,
    };
  }
}

export async function checkDependencies(): Promise<HealthResult> {
  const checks: HealthResult["checks"] = {};
  let overall: HealthStatus = "healthy";

  const db = await checkPostgres();
  checks.database = db;
  if (db.status !== "healthy") overall = "unhealthy";

  const redis = await checkRedis();
  checks.redis = redis;
  if (redis.status !== "healthy" && overall === "healthy") overall = "degraded";

  const keycloak = await checkKeycloak();
  checks.keycloak = keycloak;
  if (keycloak.status !== "healthy" && overall === "healthy") overall = "degraded";

  return {
    status: overall,
    checks,
    timestamp: nowIso(),
  };
}

/* ------------------------------------------------------------------ */
/* Structured logging helper for health events                        */
/* ------------------------------------------------------------------ */

export function logHealthEvent(
  tier: "live" | "ready" | "deps",
  result: HealthResult,
): void {
  log.info(
    {
      event: "health.check",
      tier,
      status: result.status,
      checks: result.checks,
      request_id: "health-internal",
    },
    `health:${tier} status=${result.status}`,
  );
}
