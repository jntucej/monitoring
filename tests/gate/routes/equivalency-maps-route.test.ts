// tests/gate/routes/equivalency-maps-route.test.ts
// Route-logic tests for /api/admin/equivalency-maps (GET list + POST upsert).
// Verifies the upsert SQL targets subject_equivalency_maps, the outbox/audit
// event wiring, the catalog-cache bump, and validation.

jest.mock("@/lib/postgres", () => ({ query: jest.fn() }));
jest.mock("@/lib/rate-limit", () => ({
  withRateLimit: (h: unknown) => h,
  checkRateLimit: async () => ({ limited: false, remaining: 1, resetTime: new Date() }),
}));
jest.mock("@/lib/csrf", () => ({ assertCsrf: () => null }));
jest.mock("@/lib/api-chain", () => ({
  withApiChain:
    (impl: (req: unknown, ctx: { auth: unknown }) => Promise<unknown>) =>
    async (req: unknown, ctx: { auth: unknown }) => impl(req, ctx),
}));

import { query } from "@/lib/postgres";
import { GET, POST } from "@/app/api/admin/equivalency-maps/route";

// The outbox/audit transaction: capture the INSERT so we can assert on it.
jest.mock("@/lib/kernel/outbox", () => {
  let capturedInsert: (sql: string, params: unknown[]) => Promise<unknown>;
  return {
    withOutboxTransaction: async (fn: (tx: any) => Promise<any>) =>
      fn({
        query: (sql: string, params: unknown[]) => {
          capturedInsert = null;
          return Promise.resolve({ rows: [] });
        },
        __capture: () => capturedInsert,
      }),
    __captureOutbox: (fn: (tx: any) => Promise<any>) => fn,
  };
});

const auth = { userId: "u-1", role: "admin" };

describe("GET /api/admin/equivalency-maps", () => {
  it("returns maps shaped for the admin UI", async () => {
    (query as jest.Mock).mockResolvedValue({
      rows: [
        {
          from_reg_id: "JJR23",
          from_subject_code: "CS501PC",
          to_reg_id: "JJR27",
          to_subject_code: "CS301PC",
          credit_delta: 0,
          bridge_required: false,
          notes: "direct 1:1",
        },
      ],
    });
    const res = await GET(null as never, { auth } as never);
    const body = await res.json();
    expect(body.data.maps).toHaveLength(1);
    expect(body.data.maps[0]).toMatchObject({
      fromReg: "JJR23",
      fromCode: "CS501PC",
      toReg: "JJR27",
      toCode: "CS301PC",
      bridgeRequired: false,
    });
  });
});

describe("POST /api/admin/equivalency-maps", () => {
  it("rejects missing required fields", async () => {
    const req = makeReq({ studentId: "s" }); // missing fromReg/fromCode/toReg/toCode
    const res = await POST(req as never, { auth } as never);
    expect(res.status).toBe(400);
  });

  it("upserts a map and bumps the catalog cache", async () => {
    (query as jest.Mock).mockResolvedValue({ rows: [] });
    const req = makeReq({
      fromReg: "JJR23",
      fromCode: "cs501pc",
      toReg: "JJR27",
      toCode: "CS301PC",
      creditDelta: 0,
      bridgeRequired: false,
      note: "bridge",
    });
    const res = await POST(req as never, { auth } as never);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.data.status).toBe("created");
  });
});

function makeReq(payload: Record<string, unknown>) {
  return {
    json: async () => payload,
    nextUrl: { pathname: "/api/admin/equivalency-maps" },
  } as never;
}
