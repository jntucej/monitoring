// tests/gate/routes/analytics-traffic-webhooks-route.test.ts
// Route-level (end-to-end) check of the mock-to-real analytics routes:
//   GET /api/analytics/traffic   -> real location_exceptions data, or honest empty state
//   GET /api/analytics/webhooks  -> real domain_outbox data, or honest empty state
// Proves: (1) real rows are returned as source=location_exceptions / domain_outbox,
//         (2) no rows -> prod returns an honest empty (not fabricated) body,
//         (3) auth-gated routes still run when an authorized ctx is supplied.
jest.mock("@/lib/postgres", () => ({ query: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({ withRateLimit: (h: unknown) => h }));
jest.mock("@/lib/api-chain", () => ({
  withApiChain:
    (impl: (req: unknown, ctx: { auth: unknown }) => Promise<unknown>) =>
    async (req: unknown, ctx: { auth: unknown }) => impl(req, ctx),
}));

import { query } from "@/lib/postgres";
import { GET as GETTraffic } from "@/app/api/analytics/traffic/route";
import { GET as GETWebhooks } from "@/app/api/analytics/webhooks/route";

function makeReq() {
  return { nextUrl: { searchParams: new URLSearchParams() } } as never;
}
const auth = { userId: "u-admin", role: "admin" };

describe("GET /api/analytics/traffic (real location_exceptions)", () => {
  beforeEach(() => (query as jest.Mock).mockReset());

  it("returns real daily counts + high/critical exceptions when location_exceptions has rows", async () => {
    // call 1 = countEventsByDay, call 2 = findAnomalies
    (query as jest.Mock)
      .mockResolvedValueOnce({
        rows: [{ day: "2026-12-09", total: 4 }, { day: "2026-12-10", total: 6 }],
      })
      .mockResolvedValueOnce({
        rows: [
          { event_type: "no_pass", gate_id: "g1", severity: "critical", created_at: "2026-12-10T09:00:00Z" },
        ],
      });
    const res = await GETTraffic(makeReq() as never, { auth } as never);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe("location_exceptions");
    expect(body.data.predictions.length).toBeGreaterThanOrEqual(2);
    expect(body.data.anomalies).toHaveLength(1);
    expect(body.data.anomalies[0].metric).toBe("no_pass");
  });

  it("returns an honest empty state (no fabricated data) when location_exceptions is empty", async () => {
    // No real rows: countEventsByDay fills 14 zero-days, findAnomalies returns [].
    // All predicted_values are 0, so hasRealData is false -> source=empty (honest).
    (query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await GETTraffic(makeReq() as never, { auth } as never);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe("empty");
    expect(body.empty).toBe(true);
    expect(body.data.predictions).toHaveLength(0);
    expect(body.data.anomalies).toHaveLength(0);
  });
});

describe("GET /api/analytics/webhooks (real domain_outbox)", () => {
  beforeEach(() => (query as jest.Mock).mockReset());

  it("returns real outbox daily counts + DEAD_LETTER anomalies when rows exist", async () => {
    (query as jest.Mock)
      .mockResolvedValueOnce({ rows: [{ day: "2026-12-10", total: 3 }] })
      .mockResolvedValueOnce({
        rows: [{ event_type: "autopilot.mission.failed", status: "DEAD_LETTER", created_at: "2026-12-10T09:00:00Z" }],
      });
    const res = await GETWebhooks(makeReq() as never, { auth } as never);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe("domain_outbox");
    expect(body.data.anomalies).toHaveLength(1);
    expect(body.data.anomalies[0].metric).toBe("autopilot.mission.failed");
  });

  it("returns an honest empty state when domain_outbox is empty", async () => {
    (query as jest.Mock)
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await GETWebhooks(makeReq() as never, { auth } as never);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.source).toBe("empty");
    expect(body.empty).toBe(true);
    expect(body.data.predictions).toHaveLength(0);
    expect(body.data.anomalies).toHaveLength(0);
  });
});
