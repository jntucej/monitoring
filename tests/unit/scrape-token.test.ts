/**
 * tests/unit/scrape-token.test.ts — bearer-token guard for the Prometheus
 * scrape endpoints (/metrics and /api/metrics).
 *
 * The token itself is provisioned by scripts/02-prepare.sh into
 * .metrics.token (bind-mounted into the prometheus container) and by
 * scripts/rotate-app-secrets.sh into METRICS_SCRAPE_TOKEN. The guard must:
 *   - accept only the exact `Bearer <token>` header,
 *   - fail closed when METRICS_SCRAPE_TOKEN is unset (never "open by default"),
 *   - compare in constant time and never throw on odd input.
 */
import { describe, it, expect } from "vitest";
import { verifyScrapeToken } from "../../src/lib/scrape-token";

const TOKEN = "0123456789abcdef".repeat(4); // 64 hex chars, same shape as the real secret
const HEADER = `Bearer ${TOKEN}`;

describe("verifyScrapeToken", () => {
  it("accepts the exact bearer header", () => {
    expect(verifyScrapeToken(HEADER, TOKEN)).toBe(true);
  });

  it("rejects a missing or empty header", () => {
    expect(verifyScrapeToken(null, TOKEN)).toBe(false);
    expect(verifyScrapeToken(undefined, TOKEN)).toBe(false);
    expect(verifyScrapeToken("", TOKEN)).toBe(false);
  });

  it("rejects a token of the right length but wrong value", () => {
    const wrong = "f".repeat(64);
    expect(verifyScrapeToken(`Bearer ${wrong}`, TOKEN)).toBe(false);
  });

  it("rejects a correct prefix (truncation)", () => {
    expect(verifyScrapeToken(`Bearer ${TOKEN.slice(0, 32)}`, TOKEN)).toBe(false);
  });

  it("rejects the bare token without the Bearer scheme", () => {
    expect(verifyScrapeToken(TOKEN, TOKEN)).toBe(false);
  });

  it("rejects a different auth scheme", () => {
    expect(verifyScrapeToken(`Basic ${TOKEN}`, TOKEN)).toBe(false);
  });

  it("rejects padding and case variations of the scheme", () => {
    expect(verifyScrapeToken(`Bearer  ${TOKEN}`, TOKEN)).toBe(false);
    expect(verifyScrapeToken(`bearer ${TOKEN}`, TOKEN)).toBe(false);
    expect(verifyScrapeToken(`Bearer ${TOKEN} `, TOKEN)).toBe(false);
  });

  it("fails closed when the expected token is unset or empty", () => {
    expect(verifyScrapeToken(HEADER, "")).toBe(false);
    expect(verifyScrapeToken(HEADER, undefined)).toBe(false);
    expect(verifyScrapeToken(HEADER, null)).toBe(false);
  });

  it("does not throw on a very long header", () => {
    expect(() => verifyScrapeToken(`Bearer ${"a".repeat(10_000)}`, TOKEN)).not.toThrow();
    expect(verifyScrapeToken(`Bearer ${"a".repeat(10_000)}`, TOKEN)).toBe(false);
  });
});
