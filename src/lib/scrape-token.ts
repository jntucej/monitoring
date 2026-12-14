import { timingSafeEqual } from "crypto";

/**
 * Bearer-token guard for the Prometheus scrape endpoints.
 *
 * Both `/metrics` (in-process registry) and `/api/metrics` (DB-backed api_metrics)
 * are scrape targets. They live under the middleware BYPASS_PATHS list because
 * Prometheus has no user session, which means the route handler is the only
 * place the scrape credential can be enforced.
 *
 * The token is provisioned once and shared by the scraper:
 *   scripts/02-prepare.sh        → .metrics.token (bind-mounted read-only into
 *                                  the prometheus container at
 *                                  /etc/prometheus/metrics.token)
 *   scripts/rotate-app-secrets.sh → METRICS_SCRAPE_TOKEN (app runtime)
 * Both must carry the same value.
 *
 * Fail-closed semantics: if METRICS_SCRAPE_TOKEN is unset or empty, every
 * request is rejected. An unconfigured stack loses metrics (visible as
 * `up{job="gate_web"} == 0`) instead of silently exposing request paths,
 * error counts, and security signals to anyone who can reach the URL.
 */
export function verifyScrapeToken(
  authHeader: string | null | undefined,
  expectedToken: string | null | undefined,
): boolean {
  if (!expectedToken) return false;
  if (!authHeader) return false;

  const expected = Buffer.from(`Bearer ${expectedToken}`, "utf8");
  const actual = Buffer.from(authHeader, "utf8");

  // timingSafeEqual throws on length mismatch, so guard first. Length is not
  // secret: the scheme prefix and token length are fixed by the contract.
  if (actual.length !== expected.length) return false;

  return timingSafeEqual(actual, expected);
}

/** The token as configured for this process, or "" when unset. */
export function getScrapeToken(): string {
  return process.env.METRICS_SCRAPE_TOKEN ?? "";
}

/** 401 response for a rejected scrape, with the standard challenge header. */
export function unauthorizedScrapeResponse(): Response {
  return new Response("Unauthorized", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Bearer realm="metrics"',
      "Content-Type": "text/plain",
    },
  });
}
