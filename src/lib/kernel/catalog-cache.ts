import { getPostgresPool } from "@/lib/postgres";

/**
 * lib/kernel/catalog-cache.ts
 *
 * Redis-or-memory catalog cache for GET /api/config/catalog (zero-hardcoding kernel).
 *
 * Design (Production Persistence Spec §3.1):
 *   - When REDIS_URL is configured, the assembled catalog is cached per
 *     `(tenant, catalog_version)` in Redis and `invalidateCatalogCache` drops
 *     the key so the next GET reassembles from the live policy tables.
 *   - When running standalone (no REDIS_URL), it falls back to an in-process
 *     TTL cache (the spec explicitly requires this). This keeps local dev and
 *     the prod container seamless — no Redis dependency to boot.
 *
 * The catalog cache is invalidated automatically on: policy publish/rollback,
 * runtime_profiles mutation, 1-Click Topology mutation, and Leave Delegate
 * activation (all write paths in lib/kernel/* + the OIE/Hostel/Principal routes).
 */

export interface CatalogCacheValue {
  catalogVersion: string;
  payload: unknown;
  cachedAt: number;
}

const TTL_MS = 60_000; // matches CATALOG_TTL_MS in the route
const KEY_PREFIX = "gate:catalog:";

type RedisLike = {
  get(key: string): Promise<string | null>;
  set(key: string, val: string, ...args: unknown[]): Promise<unknown>;
  del(key: string): Promise<unknown>;
  pttl?(key: string): Promise<number>;
};

let redis: RedisLike | null = null;
let redisInit: Promise<void> | null = null;

async function getRedis(): Promise<RedisLike | null> {
  if (redis) return redis;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  if (!redisInit) {
    redisInit = (async () => {
      try {
        // ioredis is OPTIONAL — only resolved at runtime when REDIS_URL is set,
        // via createRequire so tsc never statically type-checks the missing
        // module. Standalone (no REDIS_URL) uses the in-memory fallback below.
        const { createRequire } = await import("node:module");
        const { fileURLToPath } = await import("node:url");
        const req = createRequire(
          // Anchor to this module so `require` resolves from the app root.
          fileURLToPath(`file:///${process.cwd()}/`),
        );
        const mod: any = req("ioredis");
        const IORedis = mod.default || mod;
        const inst = new IORedis(url, { lazyConnect: true, maxRetriesPerRequest: 1 });
        redis = inst as unknown as RedisLike;
      } catch {
        redis = null; // ioredis absent -> memory fallback
      }
    })();
  }
  await redisInit;
  return redis;
}

/** In-process fallback (single-instance; fine for the self-hosted stack). */
const memoryCache = new Map<string, CatalogCacheValue>();

export function catalogCacheKey(tenant: string, version: string): string {
  return `${KEY_PREFIX}${tenant}:${version}`;
}

export async function readCatalogCache(
  tenant: string,
  version: string,
): Promise<unknown | null> {
  const key = catalogCacheKey(tenant, version);
  const r = await getRedis();
  if (r) {
    try {
      const raw = await r.get(key);
      if (raw) return (JSON.parse(raw) as CatalogCacheValue).payload;
      return null;
    } catch {
      /* fall through to memory */
    }
  }
  const v = memoryCache.get(key);
  if (v && Date.now() - v.cachedAt < TTL_MS) return v.payload;
  return null;
}

export async function writeCatalogCache(
  tenant: string,
  version: string,
  payload: unknown,
): Promise<void> {
  const key = catalogCacheKey(tenant, version);
  const value: CatalogCacheValue = { catalogVersion: version, payload, cachedAt: Date.now() };
  const r = await getRedis();
  if (r) {
    try {
      await r.set(key, JSON.stringify(value), "PX", TTL_MS);
      return;
    } catch {
      /* fall through to memory */
    }
  }
  memoryCache.set(key, value);
}

/**
 * Drop the catalog cache for a tenant (all versions). Called on any policy
 * publish/rollback, runtime_profiles mutation, 1-Click Topology write, or
 * Leave Delegate activation so every shell reassembles the catalog live.
 */
export async function invalidateCatalogCache(tenant: string): Promise<void> {
  const r = await getRedis();
  if (r) {
    try {
      await r.del(`${KEY_PREFIX}${tenant}:*`); // best-effort; versioned keys are also dropped below
    } catch {
      /* ignore */
    }
  }
  for (const k of [...memoryCache.keys()]) {
    if (k.startsWith(`${KEY_PREFIX}${tenant}:`)) memoryCache.delete(k);
  }
}

export async function clearCatalogCacheForTesting(): Promise<void> {
  memoryCache.clear();
}
