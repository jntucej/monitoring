/**
 * tests/unit/metrics-route-auth.test.ts — /api/metrics must not be readable
 * without the scrape token.
 *
 * Background: /api/metrics is in the middleware BYPASS_PATHS list (it has to
 * be — Prometheus has no session), so the route itself is the only place the
 * scrape credential can be enforced. Before this test the route was fully
 * public through Caddy.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { NextRequest } from "next/server";

// Rate limiter + route both import @/lib/postgres; keep them off a real DB.
vi.mock("@/lib/postgres", () => ({
  query: vi.fn().mockResolvedValue({ rows: [] }),
  poolQuery: vi
    .fn()
    .mockResolvedValue({ rows: [{ count: 1, reset_at: new Date(Date.now() + 60_000).toISOString() }] }),
}));

import { GET } from "../../src/app/api/metrics/route";

const TOKEN = "0123456789abcdef".repeat(4);
const ORIGINAL = process.env.METRICS_SCRAPE_TOKEN;

function request(headers: Record<string, string> = {}) {
  return new NextRequest("http://localhost:3000/api/metrics", { headers });
}

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.METRICS_SCRAPE_TOKEN;
  else process.env.METRICS_SCRAPE_TOKEN = ORIGINAL;
});

describe("GET /api/metrics", () => {
  it("returns 401 when no Authorization header is sent", async () => {
    process.env.METRICS_SCRAPE_TOKEN = TOKEN;
    const res = await GET(request());
    expect(res.status).toBe(401);
    // The body must not leak the configured token or a hint about it.
    const body = await res.text();
    expect(body).not.toContain(TOKEN);
  });

  it("returns 401 for a wrong token", async () => {
    process.env.METRICS_SCRAPE_TOKEN = TOKEN;
    const res = await GET(request({ authorization: `Bearer ${"f".repeat(64)}` }));
    expect(res.status).toBe(401);
  });

  it("returns 401 when METRICS_SCRAPE_TOKEN is unset (fail closed)", async () => {
    delete process.env.METRICS_SCRAPE_TOKEN;
    const res = await GET(request({ authorization: `Bearer ${TOKEN}` }));
    expect(res.status).toBe(401);
  });

  it("returns 200 prometheus text for the configured token", async () => {
    process.env.METRICS_SCRAPE_TOKEN = TOKEN;
    const res = await GET(request({ authorization: `Bearer ${TOKEN}` }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    const body = await res.text();
    expect(body).toContain("api_requests_total");
    expect(body).toContain("refresh_reuse_detected_total");
  });
});
