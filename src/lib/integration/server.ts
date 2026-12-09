// Server-side helpers for the Rust integration target.
//
// `RUST_API_BASE` is a SERVER env var (never NEXT_PUBLIC) used only by the
// Next.js BFF to proxy real-time streams to the Rust core. It is ignored in
// production builds: the Rust core is a development/integration target, and a
// production deployment keeps the Next BFF as the single data source.
//
// Why a proxy for SSE specifically: browser `EventSource` cannot set an
// Authorization header. The BFF can read the HttpOnly access_token cookie and
// forward it as a Bearer token, so the same-origin EventSource keeps working
// while the Rust core remains the authoritative stream producer.

/** Base URL of the Rust core, or null when not configured. */
export function rustApiBase(): string | null {
  const raw = (process.env.RUST_API_BASE ?? "").trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, "");
}

/** True when the BFF should proxy to the Rust core (dev/integration only). */
export function rustProxyEnabled(): boolean {
  if (process.env.NODE_ENV === "production") return false;
  return rustApiBase() !== null;
}

/** Absolute URL for a Rust-core path. */
export function rustUrl(path: string): string | null {
  const base = rustApiBase();
  if (!base) return null;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Resolve the access token presented to a Next request: `Authorization: Bearer`
 * first, then the HttpOnly `access_token` cookie set at login.
 */
export function accessTokenFromRequest(req: {
  headers: { get(name: string): string | null };
  cookies: { get(name: string): { value: string } | undefined };
}): string | null {
  const raw = (req.headers.get("authorization") ?? "").trim();
  const match = raw.match(/^Bearer\s+(.+)$/i);
  if (match) return match[1].trim();
  const cookie = req.cookies.get("access_token")?.value;
  return cookie || (raw || null);
}
