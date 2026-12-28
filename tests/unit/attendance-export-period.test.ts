import { describe, it, expect, vi, beforeEach } from "vitest";

// ── Mocks ─────────────────────────────────────────────────────────────
const mockQuery = vi.fn();

vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));

vi.mock("@/lib/rate-limit", () => ({
  withRateLimit: (handler: unknown) => handler,
}));

vi.mock("@/lib/csrf", () => ({
  assertCsrf: () => null,
}));

// ── Imports after mocks ───────────────────────────────────────────────
import { GET } from "@/app/api/faculty/attendance/export/route";
import type { AuthContext } from "@/lib/authContext";
import { NextRequest } from "next/server";

const FACULTY_ID = "faculty-user-1";
const CLASS_ID_1 = "class-100";
const CLASS_ID_2 = "class-200";

function makeAuth(role = "faculty"): AuthContext {
  return {
    userId: FACULTY_ID,
    role,
    departmentId: "cse",
    gateId: "gate-1",
  } as unknown as AuthContext;
}

function makeRequest(searchParams: Record<string, string>) {
  const url = new URL("http://localhost/api/faculty/attendance/export");
  for (const [k, v] of Object.entries(searchParams)) {
    url.searchParams.set(k, v);
  }
  return new NextRequest(url) as unknown as Request;
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("attendance export period filtering", () => {
  it("exports all periods when no period param is given", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: CLASS_ID_1, name: "CSE 3A", year: 3, section: "A", department_id: "cse", room_number: null, regulation: null }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await GET(makeRequest({}) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    expect(res.status).toBe(200);
    // marks query called with days + class ids only (no period_no)
    const marksCall = mockQuery.mock.calls[1];
    expect(marksCall[0]).not.toContain("period_no");
    expect(marksCall[1]).toEqual([String(30), [CLASS_ID_1]]);
  });

  it("filters marks by period_no when period param is given", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: CLASS_ID_1, name: "CSE 3A", year: 3, section: "A", department_id: "cse", room_number: null, regulation: null }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await GET(makeRequest({ period: "2" }) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    expect(res.status).toBe(200);
    const marksCall = mockQuery.mock.calls[1];
    expect(marksCall[0]).toContain("AND ar.period_no = $3::int");
    expect(marksCall[1][2]).toBe(2);
  });

  it("filters marks by period_no when period=1 is given", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: CLASS_ID_1, name: "CSE 3A", year: 3, section: "A", department_id: "cse", room_number: null, regulation: null }] })
      .mockResolvedValueOnce({ rows: [] });

    await GET(makeRequest({ period: "1" }) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    const marksCall = mockQuery.mock.calls[1];
    expect(marksCall[0]).toContain("AND ar.period_no = $3::int");
    expect(marksCall[1][2]).toBe(1);
  });

  it("returns 403 when requesting a class not assigned to the caller", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await GET(makeRequest({ class_id: "class-999" }) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    expect(res.status).toBe(403);
  });

  it("returns empty-but-valid export when faculty has no classes", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await GET(makeRequest({}) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("SECTION,FIELD,VALUE");
    expect(body).toContain("ATTENDANCE_MARK");
  });

  it("includes period in filename when period param is given", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ id: CLASS_ID_1, name: "CSE 3A", year: 3, section: "A", department_id: "cse", room_number: null, regulation: null }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await GET(makeRequest({ period: "3" }) as unknown as Request, {
      auth: makeAuth(),
    } as unknown as { auth: AuthContext });

    const disposition = res.headers.get("content-disposition") ?? "";
    expect(disposition).toContain("p3.csv");
    expect(disposition).toContain(".csv");
  });
});
