import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
const mockTxQuery = vi.fn();
const mockWithTransaction = vi.fn();

vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (...args: unknown[]) => mockWithTransaction(...args),
}));
// Bypass auth middleware so we test handler logic directly.
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: any, _opts: any) => handler,
}));
// The PATCH/POST route is wrapped in withMutationGuard (CSRF + rate-limit +
// trusted-headers). For a direct handler test, expose the raw handler.
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: any, _opts: any) => handler,
}));

describe("allocate API — faculty roster + patch", () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockTxQuery.mockReset();
    mockWithTransaction.mockReset();
    mockWithTransaction.mockImplementation(async (fn: (tx: { query: typeof mockTxQuery }) => Promise<unknown>) =>
      fn({ query: mockTxQuery }),
    );
  });

  it("GET roster returns active faculty scoped to department", async () => {
    mockQuery.mockImplementation(() => Promise.resolve({ rows: [{ id: "f1", email: "a@j", name: "Alice" }] }));
    const { GET } = await import("@/app/api/admin/timetable/allocate/route");
    const auth = { role: "hod", departmentId: "dept-cs", userId: "u1" } as any;
    const res = await GET({} as any, { auth } as any);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data).toEqual([{ id: "f1", email: "a@j", name: "Alice" }]);
    expect(mockQuery).toHaveBeenCalledWith(
      expect.stringContaining("tenant_id = $1"),
      ["JNTUHCEJ", "dept-cs"],
    );
  });

  it("GET roster reports a DB error honestly (no fake empty roster)", async () => {
    mockQuery.mockImplementation(() => Promise.reject(new Error("boom")));
    const { GET } = await import("@/app/api/admin/timetable/allocate/route");
    const auth = { role: "hod", departmentId: "dept-cs", userId: "u1" } as any;
    const res = await GET({} as any, { auth } as any);
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error?.code).toBe("DB_ERROR");
  });

  it("PATCH updates faculty_ids, target_periods and room inside an outbox transaction", async () => {
    mockTxQuery.mockImplementation(() =>
      Promise.resolve({ rows: [{ id: "alloc-1", faculty_ids: ["f1", "f2"], target_periods: 6 }] }),
    );
    const { PATCH } = await import("@/app/api/admin/timetable/allocate/[id]/route");
    const auth = { role: "hod", departmentId: "dept-cs", userId: "11111111-1111-1111-1111-111111111111" } as any;
    const req = {
      url: "http://localhost/api/admin/timetable/allocate/alloc-1",
      json: async () => ({ facultyIds: ["f1", "f2"], targetPeriods: 6, defaultRoomCode: "R101" }),
    } as any;
    const res = await PATCH(req, { auth } as any);
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockTxQuery).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE institution.subject_allocations"),
      [["f1", "f2"], 6, "R101", "alloc-1", "JNTUHCEJ"],
    );
    // Outbox event + audit trail both commit inside the same transaction.
    expect(mockTxQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO public.domain_outbox"),
      expect.any(Array),
    );
    expect(mockTxQuery).toHaveBeenCalledWith(
      expect.stringContaining("INSERT INTO public.audit_trail"),
      expect.any(Array),
    );
  });

  it("PATCH returns 404 when allocation not found", async () => {
    mockTxQuery.mockImplementation(() => Promise.resolve({ rows: [] }));
    const { PATCH } = await import("@/app/api/admin/timetable/allocate/[id]/route");
    const auth = { role: "hod", departmentId: "dept-cs", userId: "u1" } as any;
    const req = {
      url: "http://localhost/api/admin/timetable/allocate/missing",
      json: async () => ({ targetPeriods: 3 }),
    } as any;
    const res = await PATCH(req, { auth } as any);
    expect(res.status).toBe(404);
  });

  it("PATCH returns 400 when no updatable fields provided", async () => {
    const { PATCH } = await import("@/app/api/admin/timetable/allocate/[id]/route");
    const auth = { role: "hod", departmentId: "dept-cs", userId: "u1" } as any;
    const req = {
      url: "http://localhost/api/admin/timetable/allocate/alloc-1",
      json: async () => ({}),
    } as any;
    const res = await PATCH(req, { auth } as any);
    expect(res.status).toBe(400);
  });
});
