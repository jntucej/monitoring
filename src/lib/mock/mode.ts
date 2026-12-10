// Backend target resolution (U5 integration). The Rust core serves the read
// allow-list via NEXT_PUBLIC_RUST_API_BASE; everything else stays on the BFF.
// Mock mode has been removed: there is no in-memory fetch shim.

export type AppMode = "integrated";
export type BackendTarget = "integration" | "production";

/**
 * Base URL of the Rust core (e.g. http://127.0.0.1:3011). Empty/unset means
 * the integration target is not configured.
 */
export function getRustApiBase(): string | null {
  if (typeof process === "undefined") return null;
  const raw = (process.env.NEXT_PUBLIC_RUST_API_BASE ?? "").trim();
  return raw.length > 0 ? raw : null;
}

export function getAppMode(): AppMode {
  return "integrated";
}

export function getBackendTarget(): BackendTarget {
  if (typeof process === "undefined") return "production";
  if (process.env.NODE_ENV === "production") return "production";
  // An explicit Rust base means the dev integration target; otherwise BFF.
  if (getRustApiBase()) return "integration";
  return "production";
}

export function isIntegrationMode(): boolean {
  return getBackendTarget() === "integration";
}
