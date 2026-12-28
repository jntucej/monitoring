/**
 * tests/unit/academic-hierarchy-api.test.ts — regression suite for academic hierarchy
 * API routes (programs, branches, years, entry modes, regulations, courses, backups).
 *
 * Mocks the postgres layer and authorization middleware so only route guard wiring,
 * request/response shape, and validation are under test — no database or JWT required.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// ─── Mock authorization middleware (bypass JWT) ─────────────────────────────

const authzCapture = vi.hoisted(() => ({
  options: undefined as Record<string, unknown> | undefined,
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, options: Record<string, unknown>) => {
    authzCapture.options = options;
    return async (_req: NextRequest) => {
      return (handler as (
        req: NextRequest,
        ctx: { auth: unknown },
      ) => Promise<Response>)(_req, { auth: { userId: "test-admin", role: "admin" } });
    };
  },
}));

// Mock mutation-guard to call handler directly with fake auth context
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, _options: Record<string, unknown>) => {
    return async (req: NextRequest) => {
      return (handler as (
        req: NextRequest,
        ctx: { auth: unknown },
      ) => Promise<Response>)(req, { auth: { userId: "test-admin", role: "admin" } });
    };
  },
}));

// ─── Mock postgres layer ──────────────────────────────────────────────────

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  poolQuery: (...args: unknown[]) => mockQuery(...args),
  withTransaction: vi.fn(),
  db: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    })),
  },
  getPostgresPool: vi.fn(),
  getTelegramPool: vi.fn(),
  tgQuery: vi.fn(),
  tgTransaction: vi.fn(),
  default: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ data: [], error: null })),
      })),
    })),
  },
}));

// ─── Helpers ───────────────────────────────────────────────────────────────

function req(
  url: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return new NextRequest(`http://localhost${url}`, {
    method,
    headers: { authorization: "Bearer test-token", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function callRoute(
  routeModule: Record<string, unknown>,
  method: string,
  url: string,
  body?: unknown,
  headers?: Record<string, string>,
) {
  const handler = routeModule[method as keyof typeof routeModule];
  if (!handler) {
    throw new Error(`No ${method} export on route module`);
  }
  const res = await (handler as Function)(req(url, method, body, headers));
  return { status: res.status, json: await res.json() };
}

// ─── Tests ─────────────────────────────────────────────────────────────────

describe("Academic hierarchy API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockQuery.mockReset();
  });

  describe("GET /api/academic/programs", () => {
    it("returns programs list for authenticated admin", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "BTECH", name: "B.Tech" }] });
      const mod = await import("@/app/api/academic/programs/route");
      const { status, json } = await callRoute(mod, "GET", "/api/academic/programs");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
      expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    it("lets database errors propagate (Next.js catches at higher level)", async () => {
      mockQuery.mockRejectedValueOnce(new Error("DB down"));
      const mod = await import("@/app/api/academic/programs/route");
      await expect(callRoute(mod, "GET", "/api/academic/programs")).rejects.toThrow("DB down");
    });
  });

  describe("POST /api/academic/programs", () => {
    it("creates a program and returns 201", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ code: "BTECH", name: "B.Tech", duration_years: 4, program_code: null }],
      });
      const mod = await import("@/app/api/academic/programs/route");
      const { status, json } = await callRoute(mod, "POST", "/api/academic/programs", {
        code: "BTECH",
        name: "B.Tech",
        durationYears: 4,
      });
      expect(status).toBe(201);
      expect(json.success).toBe(true);
    });

    it("rejects missing required fields with 400", async () => {
      const mod = await import("@/app/api/academic/programs/route");
      const { status, json } = await callRoute(mod, "POST", "/api/academic/programs", {
        code: "BTECH",
      });
      expect(status).toBe(400);
      expect(json.success).toBe(false);
    });
  });

  describe("DELETE /api/academic/programs/[code] — safe delete", () => {
    it("deletes program when no dependencies exist", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            can_delete: true,
            impact_count: 0,
            impacts: [],
            snapshot_id: "snap-1",
            message: "Program deleted successfully",
          },
        ],
      });
      const mod = await import("@/app/api/academic/programs/[code]/route");
      const { status, json } = await callRoute(
        mod,
        "DELETE",
        "/api/academic/programs/BTECH?reason=cleanup",
      );
      expect(status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.canDelete).toBe(true);
    });

    it("rejects deletion when dependencies exist", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            can_delete: false,
            impact_count: 3,
            impacts: [{ type: "class", name: "CSE-A", impact: "Will be deactivated" }],
            snapshot_id: "snap-1",
            message: "Cannot delete: dependent records exist",
          },
        ],
      });
      const mod = await import("@/app/api/academic/programs/[code]/route");
      const { status, json } = await callRoute(
        mod,
        "DELETE",
        "/api/academic/programs/BTECH?reason=cleanup",
      );
      expect(status).toBe(409);
      expect(json.success).toBe(false);
      expect(json.error).toBe("PROTECTED_DELETE");
    });
  });

  describe("POST /api/academic/programs/[code]/dry-run", () => {
    it("returns impact report without deleting", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            can_delete: true,
            impact_count: 2,
            impacts: [],
            snapshot_id: null,
            message: "Safe to delete",
          },
        ],
      });
      const mod = await import("@/app/api/academic/programs/[code]/dry-run/route");
      const { status, json } = await callRoute(
        mod,
        "POST",
        "/api/academic/programs/BTECH/dry-run?reason=preview",
      );
      expect(status).toBe(200);
      expect(json.success).toBe(true);
      expect(json.data.canDelete).toBe(true);
    });
  });

  describe("PATCH /api/academic/programs/[code] — update", () => {
    it("updates program fields", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ code: "BTECH", name: "Updated", duration_years: 4 }],
      });
      const mod = await import("@/app/api/academic/programs/[code]/route");
      const { status, json } = await callRoute(mod, "PATCH", "/api/academic/programs/BTECH", {
        name: "Updated",
        durationYears: 4,
        isActive: true,
      });
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe("GET /api/academic/branches", () => {
    it("returns branches list", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "05", shortName: "CSE" }] });
      const mod = await import("@/app/api/academic/branches/route");
      const { status, json } = await callRoute(mod, "GET", "/api/academic/branches");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe("POST /api/academic/branches", () => {
    it("creates a branch", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "05", shortName: "CSE" }] });
      const mod = await import("@/app/api/academic/branches/route");
      const { status } = await callRoute(mod, "POST", "/api/academic/branches", {
        code: "05",
        shortName: "CSE",
        fullName: "Computer Science",
      });
      expect(status).toBe(201);
    });
  });

  describe("DELETE /api/academic/branches/[code] — safe delete", () => {
    it("returns 409 when dependencies exist", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            can_delete: false,
            impact_count: 1,
            impacts: [{ type: "class", name: "CSE-A", impact: "Will be deactivated" }],
            snapshot_id: null,
            message: "Cannot delete",
          },
        ],
      });
      const mod = await import("@/app/api/academic/branches/[code]/route");
      const { status, json } = await callRoute(mod, "DELETE", "/api/academic/branches/05?reason=cleanup");
      expect(status).toBe(409);
      expect(json.success).toBe(false);
      expect(json.error).toBe("PROTECTED_DELETE");
    });
  });

  describe("POST /api/academic/branches/[code]/dry-run", () => {
    it("returns impact report", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ can_delete: true, impact_count: 0, impacts: [], snapshot_id: null, message: "Safe" }],
      });
      const mod = await import("@/app/api/academic/branches/[code]/dry-run/route");
      const { status, json } = await callRoute(mod, "POST", "/api/academic/branches/05/dry-run");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe("GET /api/academic/years", () => {
    it("returns years list", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "2026-27", isCurrent: true }] });
      const mod = await import("@/app/api/academic/years/route");
      const { status, json } = await callRoute(mod, "GET", "/api/academic/years");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe("PATCH /api/academic/years/[code] — set current", () => {
    it("toggles current year", async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [] }) // unset all current
        .mockResolvedValueOnce({ rows: [{ code: "2026-27", start_date: "2026-07-01", end_date: "2027-06-30", is_current: true, created_at: "2026-07-01" }] }); // update
      const mod = await import("@/app/api/academic/years/[code]/route");
      const { status } = await callRoute(mod, "PATCH", "/api/academic/years/2026-27", {
        isCurrent: true,
      });
      expect(status).toBe(200);
    });
  });

  describe("POST /api/academic/entry-modes", () => {
    it("creates an entry mode", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "1A", programCode: "BTECH" }] });
      const mod = await import("@/app/api/academic/entry-modes/route");
      const { status } = await callRoute(mod, "POST", "/api/academic/entry-modes", {
        code: "1A",
        programCode: "BTECH",
        label: "Regular B.Tech",
      });
      expect(status).toBe(201);
    });
  });

  describe("GET /api/academic/regulations", () => {
    it("returns regulations list", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ code: "R23", programCode: "BTECH" }] });
      const mod = await import("@/app/api/academic/regulations/route");
      const { status, json } = await callRoute(mod, "GET", "/api/academic/regulations");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });
  });

  describe("POST /api/academic/courses — auto-expand classes", () => {
    it("creates a course and auto-expands classes", async () => {
      mockQuery
        .mockResolvedValueOnce({ rows: [{ code: "05" }] }) // branch check
        .mockResolvedValueOnce({ rows: [{ code: "R23" }] }) // regulation check
        .mockResolvedValueOnce({ rows: [{ code: "CS101", title: "Programming", branch_code: "05", regulation_code: "R23", semester_number: 1, credits: 3, is_active: true, effective_from: "2026-07-01", effective_to: null }] }) // insert course
        .mockResolvedValueOnce({ rows: [] }); // class expansion
      const mod = await import("@/app/api/academic/courses/route");
      const { status } = await callRoute(mod, "POST", "/api/academic/courses", {
        code: "CS101",
        title: "Programming",
        branchCode: "05",
        regulationCode: "R23",
        semesterNumber: 1,
        credits: 3,
      });
      expect(status).toBe(201);
      expect(mockQuery).toHaveBeenCalledTimes(4);
    });

    it("rejects missing required fields", async () => {
      const mod = await import("@/app/api/academic/courses/route");
      const { status } = await callRoute(mod, "POST", "/api/academic/courses", {
        code: "CS101",
      });
      expect(status).toBe(400);
    });
  });

  describe("GET /api/academic/backups", () => {
    it("returns backup snapshots list", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [{ id: "b1", entity_type: "program" }] });
      const mod = await import("@/app/api/academic/backups/route");
      const { status, json } = await callRoute(mod, "GET", "/api/academic/backups");
      expect(status).toBe(200);
      expect(json.success).toBe(true);
    });

    it("filters by entityType when provided", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });
      const mod = await import("@/app/api/academic/backups/route");
      await callRoute(mod, "GET", "/api/academic/backups?entityType=program");
      const [sql] = mockQuery.mock.calls[0];
      expect(String(sql)).toContain("entity_type");
    });
  });

  describe("DELETE /api/academic/courses/[code] — safe delete", () => {
    it("deletes course when no dependencies", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [{ can_delete: true, impact_count: 0, impacts: [], snapshot_id: "snap-1", message: "Deleted" }],
      });
      const mod = await import("@/app/api/academic/courses/[code]/route");
      const { status } = await callRoute(mod, "DELETE", "/api/academic/courses/CS101?reason=cleanup");
      expect(status).toBe(200);
    });
  });
});
