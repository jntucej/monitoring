// src/lib/session-geo.ts
//
// Shared reverse-geolocation for client IPs. Two consumers:
//   - GET /api/admin/sessions/geo  (operator clicks "Locate")
//   - POST /api/auth/heartbeat     (background capture on normal app use)
//
// Providers are keyless and tried in order:
//   1. https://ipwho.is/<ip>
//   2. http://ip-api.com/json/<ip>
// Private / loopback addresses short-circuit to `{ resolved: false, private: true }` —
// they carry no public location, and sending them to a third party leaks
// internal network topology for no benefit.
//
// Results are cached in-process for 10 minutes. Resolved coordinates are
// written back onto live `sessions` rows for that IP when the optional
// `location` column exists (migration 20270202000000); older databases just
// skip the write.

import { query } from "@/lib/postgres";

export interface GeoResult {
  resolved: boolean;
  ip: string;
  city: string | null;
  region: string | null;
  country: string | null;
  countryCode: string | null;
  lat: number | null;
  lng: number | null;
  isp: string | null;
  timezone: string | null;
  source: "ipwho.is" | "ip-api.com" | "none";
  private: boolean;
  resolvedAt: string;
}

const CACHE_TTL_MS = 10 * 60 * 1000;
const cache = new Map<string, { at: number; value: GeoResult }>();
const inflight = new Map<string, Promise<GeoResult>>();

export function isPrivateIp(ip: string): boolean {
  const v = ip.trim().toLowerCase();
  return (
    v === "::1" ||
    v === "unknown" ||
    v === "127.0.0.1" ||
    v.startsWith("10.") ||
    v.startsWith("192.168.") ||
    v.startsWith("169.254.") ||
    v.startsWith("fc") ||
    v.startsWith("fd") ||
    v.startsWith("fe80") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(v)
  );
}

function emptyResult(ip: string, isPrivate: boolean, source: GeoResult["source"]): GeoResult {
  return {
    resolved: false,
    ip,
    city: null,
    region: null,
    country: null,
    countryCode: null,
    lat: null,
    lng: null,
    isp: null,
    timezone: null,
    source,
    private: isPrivate,
    resolvedAt: new Date().toISOString(),
  };
}

async function fetchJson(url: string): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json", "User-Agent": "mycampus-sysadmin/1.0" },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      console.warn(`[session-geo] provider ${url} returned HTTP ${res.status}`);
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    console.warn(`[session-geo] provider ${url} failed:`, err instanceof Error ? err.message : err);
    return null;
  }
}

async function resolveWithIpWho(ip: string): Promise<GeoResult | null> {
  const data = await fetchJson(`https://ipwho.is/${encodeURIComponent(ip)}`);
  if (!data || data.success === false) return null;
  const lat = Number(data.latitude);
  const lng = Number(data.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const connection = (data.connection ?? {}) as Record<string, unknown>;
  const tz = (data.timezone ?? {}) as Record<string, unknown>;
  return {
    resolved: true,
    ip,
    city: typeof data.city === "string" ? data.city : null,
    region: typeof data.region === "string" ? data.region : null,
    country: typeof data.country === "string" ? data.country : null,
    countryCode: typeof data.country_code === "string" ? data.country_code : null,
    lat,
    lng,
    isp: typeof connection.isp === "string" ? connection.isp : null,
    timezone: typeof tz.id === "string" ? tz.id : null,
    source: "ipwho.is",
    private: false,
    resolvedAt: new Date().toISOString(),
  };
}

async function resolveWithIpApi(ip: string): Promise<GeoResult | null> {
  const data = await fetchJson(
    `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,city,lat,lon,isp,timezone,query`,
  );
  if (!data || data.status !== "success") return null;
  const lat = Number(data.lat);
  const lng = Number(data.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    resolved: true,
    ip,
    city: typeof data.city === "string" ? data.city : null,
    region: typeof data.regionName === "string" ? data.regionName : null,
    country: typeof data.country === "string" ? data.country : null,
    countryCode: typeof data.countryCode === "string" ? data.countryCode : null,
    lat,
    lng,
    isp: typeof data.isp === "string" ? data.isp : null,
    timezone: typeof data.timezone === "string" ? data.timezone : null,
    source: "ip-api.com",
    private: false,
    resolvedAt: new Date().toISOString(),
  };
}

/**
 * Best-effort location write-back for every live session on this IP.
 *
 * Deliberately overwrites existing `location` values: when a user moves to a
 * new network the heartbeat updates `ip_address` first, so the row's old
 * coordinates belong to the old IP and must be replaced. Same-IP resolves are
 * served from cache, so this runs at most once per IP per cache window.
 * The `location` column is optional — older databases are caught and ignored.
 */
async function writeLocationBack(ip: string, result: GeoResult): Promise<void> {
  if (!result.resolved) return;
  try {
    await query(
      `UPDATE public.sessions
          SET location = $2::jsonb
        WHERE ip_address = $1
          AND revoked_at IS NULL`,
      [ip, JSON.stringify(result)],
    );
  } catch (err) {
    console.warn(
      "[session-geo] could not cache location on sessions:",
      err instanceof Error ? err.message : err,
    );
  }
}

/** Clear coordinates that belong to a previous (public) network now that the
 *  session is reporting a private/campus address. Cached for the same window
 *  as a normal resolve so this is not a per-request write. */
async function clearLocationBack(ip: string): Promise<void> {
  try {
    await query(
      `UPDATE public.sessions
          SET location = NULL
        WHERE ip_address = $1
          AND revoked_at IS NULL
          AND location IS NOT NULL`,
      [ip],
    );
  } catch (err) {
    console.warn(
      "[session-geo] could not clear stale location on sessions:",
      err instanceof Error ? err.message : err,
    );
  }
}

/** Resolve an IP to a location, using the shared 10-minute cache. */
export async function resolveIpLocation(ip: string): Promise<GeoResult> {
  const trimmed = ip.trim();
  if (!trimmed) return emptyResult(trimmed, false, "none");

  const hit = cache.get(trimmed);
  const fresh = hit != null && Date.now() - hit.at < CACHE_TTL_MS;

  if (isPrivateIp(trimmed)) {
    if (fresh) return hit.value;
    const result = emptyResult(trimmed, true, "none");
    cache.set(trimmed, { at: Date.now(), value: result });
    void clearLocationBack(trimmed);
    return result;
  }

  if (fresh) {
    // The IP was resolved before, but a newer session row may have been
    // created since (fresh login) with a NULL location. Re-apply the cached
    // result cheaply instead of leaving that row blank for 10 minutes.
    void writeLocationBack(trimmed, hit.value);
    return hit.value;
  }

  // Collapse concurrent requests for the same IP into one provider call.
  const running = inflight.get(trimmed);
  if (running) return running;

  const task = (async () => {
    const result =
      (await resolveWithIpWho(trimmed)) ??
      (await resolveWithIpApi(trimmed)) ??
      emptyResult(trimmed, false, "none");
    cache.set(trimmed, { at: Date.now(), value: result });
    return result;
  })();

  inflight.set(trimmed, task);
  try {
    const result = await task;
    if (result.resolved) await writeLocationBack(trimmed, result);
    return result;
  } finally {
    inflight.delete(trimmed);
  }
}
