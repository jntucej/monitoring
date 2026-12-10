// tests/gate/routes/admin-roster-list-route.test.ts
// GET /api/admin/rosters — list roster bindings, optional ?windowId= filter.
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
import { GET } from "@/app/api/admin/rosters/route";

function makeReq(search = "") {
  return { nextUrl: { searchParams: new URLSearchParams(search) } } as never;
}
const auth = { userId: "u-1", role: "admin" };

describe("GET /api/admin/rosters", () => {
  it("returns the full roster when no window filter", async () => {
    (query as jest.Mock).mockResolvedValue({
      rows: [
        {
          binding_id: "b1",
          window_id: "w1",
          student_id: "s1",
          ht_no: "23J41A0501",
          name: "Aarav",
          cgpa: 8.6,
          advisorId: null,
          status: "ROSTER_READY",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
          section: "CSE-A",
          academicStatus: null,
        },
      ],
    });
    const res = await GET(makeReq() as never, { auth } as never);
    const body = await res.json();
    expect(body.data.roster).toHaveLength(1);
    expect(body.data.roster[0]).toMatchObject({
      bindingId: "b1",
      htNo: "23J41A0501",
      status: "ROSTER_READY",
      section: "CSE-A",
      studentId: "s1",
    });
  });

  it("binds the window filter as a $1::uuid param", async () => {
    (query as jest.Mock).mockReset();
    (query as jest.Mock).mockResolvedValue({ rows: [] });
    await GET(makeReq("?windowId=abc") as never, { auth } as never);
    const [sql, params] = (query as jest.Mock).mock.calls[0];
    expect(sql).toContain("WHERE rb.window_id = $1::uuid");
    expect(params).toEqual(["abc"]);
  });
});
