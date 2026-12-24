/**
 * tests/unit/mess-menu-signoff.test.ts — committee sign-off for a draft
 * mess menu (POST /api/mess/menu/[id]/signoff): role gate, decision
 * validation, draft-only state rule, and persistence to
 * mess_menus.committee_signoff + audit.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));

const mockCsrf = vi.fn(() => null);
vi.mock("@/lib/csrf", () => ({
  assertCsrf: (...args: unknown[]) => mockCsrf(...args),
}));

const mockAddAudit = vi.fn(async () => {});
vi.mock("@/lib/db", () => ({
  addAudit: (...args: unknown[]) => mockAddAudit(...args),
}));

import { POST } from "@/app/api/mess/menu/[id]/signoff/route";

function req(role: string, body: unknown): NextRequest {
  const r = new NextRequest("http://localhost/api/mess/menu/11111111-2222-3333-4444-555555555555/signoff", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  (r as unknown as { auth: unknown }).auth = {
    userId: "99999999-8888-7777-6666-555555555555",
    role,
  };
  return r;
}

function call(body: unknown, role: string, userId = "99999999-8888-7777-6666-555555555555") {
  return POST(req(role, body), { auth: { userId, role } } as never);
}

beforeEach(() => {
  mockQuery.mockReset();
  mockAddAudit.mockClear();
  mockCsrf.mockReturnValue(null);
});

describe("role gate", () => {
  it("rejects non-committee roles with 403", async () => {
    const res = await call({ decision: "approved" }, "student");
    expect(res.status).toBe(403);
  });
  it("allows mess_incharge", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ status: "draft", week_start: "2026-12-21" }] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await call({ decision: "approved" }, "mess_incharge");
    expect(res.status).toBe(200);
  });
});

describe("decision validation", () => {
  it("rejects an unknown decision with 400", async () => {
    const res = await call({ decision: "maybe" }, "admin");
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});

describe("draft-only rule", () => {
  it("refuses sign-off on a published menu with 409", async () => {
    mockQuery.mockResolvedValue({ rows: [{ status: "published", week_start: "2026-12-21" }] });
    const res = await call({ decision: "approved" }, "admin");
    expect(res.status).toBe(409);
  });

  it("persists the record on success and writes an audit entry", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ status: "draft", week_start: "2026-12-21" }] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await call({ decision: "rejected", note: "budget" }, "principal");
    expect(res.status).toBe(200);

    const [sql, params] = mockQuery.mock.calls[1] as [string, unknown[]];
    expect(sql).toContain("SET committee_signoff = $1::jsonb");
    const record = JSON.parse(String(params[0]));
    expect(record.decision).toBe("rejected");
    expect(record.note).toBe("budget");
    expect(record.role).toBe("principal");

    expect(mockAddAudit).toHaveBeenCalled();
    const audit = mockAddAudit.mock.calls[0][0];
    expect(audit.action).toBe("MESS_MENU_SIGNOFF");
    expect(audit.details.decision).toBe("rejected");
  });

  it("404s when the menu does not exist", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const res = await call({ decision: "approved" }, "admin");
    expect(res.status).toBe(404);
  });
});
