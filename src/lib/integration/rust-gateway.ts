// Rust-core integration gateway (U5, "integration" target).
//
// In integration mode the frontend reads the Rust core for the *read* routes it
// implements, while everything else (mutations, auth, all other APIs) still goes
// to the Next.js BFF. This is deliberately a narrow allow-list so the Rust core
// can be verified against Postgres without changing production behavior.
//
// Safety:
//   * Installed only when `getBackendTarget() === "integration"`.
//   * Production builds never install it (mode.ts hard-gates NODE_ENV).
//   * Only GET requests to an explicit allow-list of paths are rerouted.
//   * Auth / device headers on the `init` are forwarded unchanged.

import { getRustApiBase, isIntegrationMode } from "@/lib/mock/mode";

type Handler = typeof fetch;

/** Paths the Rust core currently implements (read-only). Keep this tight. */
export const RUST_GATEWAY_PATHS: readonly string[] = [
  "/api/gates",
  "/api/admin/presence",
];

let installed = false;

/** Is this (method, pathname) served by the Rust core in integration mode? */
export function isRustGatewayEligible(method: string, pathname: string): boolean {
  return method.toUpperCase() === "GET" && RUST_GATEWAY_PATHS.includes(pathname);
}

/** Extract the path+query from a fetch input without its origin. */
function relativeUrl(input: RequestInfo | URL): string {
  const raw =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.href
        : input.url;
  return raw.replace(/^https?:\/\/[^/]+/, "");
}

/**
 * If `input` is an eligible read, return the absolute Rust-core URL; else null.
 * Pure + testable (no window access).
 */
export function resolveRustGatewayUrl(
  input: RequestInfo | URL,
  base: string,
): string | null {
  const relative = relativeUrl(input);
  const [pathname, search] = relative.split("?");
  if (!isRustGatewayEligible("GET", pathname)) return null;
  return `${base.replace(/\/+$/, "")}${pathname}${search ? `?${search}` : ""}`;
}

/**
 * Install the gateway on `window.fetch`. Idempotent. Returns whether it is
 * active. No-op outside integration mode / in production / during SSR.
 */
export function installRustGatewayFetch(): { active: boolean } {
  if (installed) return { active: isIntegrationMode() };
  if (typeof window === "undefined") return { active: false };
  if (!isIntegrationMode()) return { active: false };
  const base = getRustApiBase();
  if (!base) return { active: false };

  const original = window.fetch.bind(window) as Handler;
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const method =
      init?.method ??
      (typeof input === "object" && !(input instanceof URL)
        ? (input as Request).method
        : "GET");
    const relative = relativeUrl(input);
    const pathname = relative.split("?")[0];
    if (isRustGatewayEligible(method, pathname)) {
      const target = resolveRustGatewayUrl(input, base);
      if (target) return original(target, init);
    }
    return original(input, init);
  }) as typeof fetch;

  installed = true;
  // eslint-disable-next-line no-console
  console.info("[integration] Rust gateway active for", RUST_GATEWAY_PATHS.join(", "));
  return { active: true };
}

/** Best-effort teardown (tests). */
export function uninstallRustGatewayFetch(): void {
  installed = false;
}
