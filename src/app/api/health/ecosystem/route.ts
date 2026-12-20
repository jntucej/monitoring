import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

/**
 * GET /api/health/ecosystem — unified, read-only ecosystem health view.
 *
 * The "Service Health Federation & Unified Registry" first increment from
 * 03_TARGET_ARCHITECTURE: one endpoint that polls each in-repo / sidecar
 * subsystem and reports live state. It never writes to any target and never
 * restarts anything.
 *
 * Probes:
 *   postgres   — the shared instance this app is running from (query pg_is_in_recovery()).
 *   redis      — TCP/PING if REDIS_URL is configured.
 *   autopilot  — HTTP GET to the AUTOPILOT control-plane /health (Rust, :8401).
 *   ollama     — HTTP GET to Ollama's /api/version if OLLAMA_BASE is set.
 *   outbox     — count of PENDING domain_outbox rows (delivery backlog).
 *
 * Each probe degrades to DOWN on failure instead of throwing, so the endpoint
 * always returns a complete view.
 */
interface ProbeResult {
  service: string;
  state: "UP" | "DOWN" | "UNCONFIGURED";
  latency_ms?: number;
  detail?: string;
}

async function probePostgres(): Promise<ProbeResult> {
  const t0 = Date.now();
  try {
    const { rows } = await query("SELECT pg_is_in_recovery() AS r");
    return { service: "postgres", state: "UP", latency_ms: Date.now() - t0, detail: rows[0]?.r ? "recovery" : "primary" };
  } catch (e) {
    return { service: "postgres", state: "DOWN", latency_ms: Date.now() - t0, detail: String(e).slice(0, 120) };
  }
}

async function probeRedis(): Promise<ProbeResult> {
  if (!process.env.REDIS_URL && !process.env.REDIS_HOST) {
    return { service: "redis", state: "UNCONFIGURED" };
  }
  const t0 = Date.now();
  try {
    // Reuse the app's own Redis client factory (same one checkSystemHealth uses)
    // so we don't duplicate connection config.
    const { createClient } = await import("redis");
    const url =
      process.env.REDIS_URL ??
      `redis://${process.env.REDIS_HOST ?? "127.0.0.1"}:${process.env.REDIS_PORT ?? "6379"}`;
    const client = createClient({ url });
    await client.connect();
    await client.ping();
    client.disconnect();
    return { service: "redis", state: "UP", latency_ms: Date.now() - t0 };
  } catch (e) {
    return { service: "redis", state: "DOWN", latency_ms: Date.now() - t0, detail: String(e).slice(0, 120) };
  }
}

async function probeHttp(name: string, base: string | undefined, path: string): Promise<ProbeResult> {
  if (!base) return { service: name, state: "UNCONFIGURED" };
  const t0 = Date.now();
  try {
    const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(3000) });
    if (res.ok || res.status === 401) {
      // 401 = service up, auth wall intact (matches the ecosystem-baseline
      // "401 = UP" semantic for Keycloak-style probes).
      return { service: name, state: "UP", latency_ms: Date.now() - t0, detail: `HTTP ${res.status}` };
    }
    return { service: name, state: "DOWN", latency_ms: Date.now() - t0, detail: `HTTP ${res.status}` };
  } catch (e) {
    return { service: name, state: "DOWN", latency_ms: Date.now() - t0, detail: String(e).slice(0, 120) };
  }
}

export async function GET() {
  try {
    const [postgres, redis, autopilot, ollama] = await Promise.all([
      probePostgres(),
      probeRedis(),
      probeHttp("autopilot", process.env.AUTOPILOT_API_BASE ?? "http://127.0.0.1:8401", "/health"),
      probeHttp("ollama", process.env.OLLAMA_BASE ?? undefined, "/api/version"),
    ]);

    // Outbox backlog — read-only count, best-effort.
    let outboxPending = -1;
    try {
      const { rows } = await query(
        `SELECT COUNT(*)::int AS n FROM public.domain_outbox WHERE status = 'PENDING'`
      );
      outboxPending = rows[0]?.n ?? 0;
    } catch {
      /* outbox may not exist yet — leave as unknown */
    }

    const probes = [postgres, redis, autopilot, ollama];
    const overall = probes.some((p) => p.state === "DOWN") ? "degraded" : "healthy";
    return ok({
      generated_at: new Date().toISOString(),
      overall,
      probes,
      outbox_pending: outboxPending,
    });
  } catch (e) {
    return fail("INTERNAL_ERROR", "ecosystem health probe failed", 500, { cause: e });
  }
}
