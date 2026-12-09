// Frontend-independence (U2/U3) + Rust-core integration (U5): one env-driven
// mode switch with three targets:
//
//   mock         — client-side fetch shim; whole UI runs with zero backend.
//   integration  — the frontend reads the Rust core (Postgres-backed) for the
//                  routes it implements, via NEXT_PUBLIC_RUST_API_BASE. Used to
//                  verify the Rust backend without touching production.
//   production   — the Next.js BFF is the single data source (default).
//
// The flag is read once from env. It is a NO-OP in any production build:
// `NEXT_PUBLIC_*` is inlined at build time and we additionally guard on
// NODE_ENV, so even a leaked var can never activate mock/integration in prod.
// Production auth/RBAC are untouched — mock mode only swaps the client fetch
// layer; integration only reroutes explicitly supported read routes.

export type AppMode = "mock" | "integrated";
export type BackendTarget = "mock" | "integration" | "production";

function resolveMode(): AppMode {
  if (typeof process === "undefined") return "integrated";
  const raw =
    process.env.NEXT_PUBLIC_APP_MODE ?? process.env.APP_MODE ?? "integrated";
  const mode: AppMode = raw === "mock" ? "mock" : "integrated";
  // Hard safety gate: never run mock in a production build, no matter what
  // the env says. This is the "no production auth bypass" safeguard.
  if (process.env.NODE_ENV === "production") return "integrated";
  return mode;
}

export function isMockMode(): boolean {
  return resolveMode() === "mock";
}

export function getAppMode(): AppMode {
  return resolveMode();
}

/**
 * Base URL of the Rust core (e.g. http://127.0.0.1:3011). Empty/unset means the
 * integration target is not configured.
 */
export function getRustApiBase(): string | null {
  if (typeof process === "undefined") return null;
  const raw = (process.env.NEXT_PUBLIC_RUST_API_BASE ?? "").trim();
  return raw.length > 0 ? raw : null;
}

/**
 * The effective backend target. Production builds always resolve to
 * `production`, regardless of env (safety gate). In dev: mock wins, then an
 * explicit Rust base, else the BFF.
 */
export function getBackendTarget(): BackendTarget {
  if (typeof process === "undefined") return "production";
  if (process.env.NODE_ENV === "production") return "production";
  if (isMockMode()) return "mock";
  if (getRustApiBase()) return "integration";
  return "production";
}

export function isIntegrationMode(): boolean {
  return getBackendTarget() === "integration";
}
