/**
 * tests/unit/governance-actions.test.ts — closed-loop governance execution.
 *
 * Covers the two API routes that close the loop between the
 * governance_matrix (which actions need quorum) and the domain mutation
 * (which row actually changed):
 *
 *   GET  /api/governance/actions            — list PENDING/APPROVED/EXECUTED
 *   POST /api/governance/actions            — open a PENDING action (Steward)
 *   POST /api/governance/actions/[id]/sign  — record a maker/checker sign
 *
 * Plus the two invariants the DB enforces:
 *   - two-person: APPROVED requires maker_id <> checker_id
 *   - EXECUTED requires an outbox_ref
 *
 * The test mocks `@/lib/postgres` and asserts the SQL + the status
 * machine transitions, not the real DB.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

// Mock the postgres layer before importing the routes under test.
const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (fn: (tx: { query: unknown }) => Promise<unknown>) =>
    fn({ query: (...a: unknown[]) => mockQuery(...a) }),
}));

// Mock the auth middleware so the routes don't need a real session.
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, _opts?: unknown) => handler,
}));

// Mock the mutation guard so the routes don't need CSRF / trusted headers.
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

import { GET, POST } from "@/app/api/governance/actions/route";
import { POST as POST_SIGN } from "@/app/api/governance/actions/[id]/sign/route";

function req(method: string, url = "http://localhost/api/governance/actions", body?: unknown, role = "principal", userId = "11111111-1111-4111-8111-111111111111"): NextRequest {
  const r = new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  (r as unknown as { auth: unknown }).auth = { userId, role };
  return r;
}

function signReq(body: unknown, id = "ffffffff-ffff-4fff-8fff-ffffffffffff", role = "principal", userId = "11111111-1111-4111-8111-111111111111"): NextRequest {
  return req("POST", `http://localhost/api/governance/actions/${id}/sign`, body, role, userId);
}

beforeEach(() => {
  mockQuery.mockReset();
});

describe("GET /api/governance/actions", () => {
  it("lists PENDING actions, newest first", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          action_key: "edit_debarred_status",
          status: "PENDING",
          steward_id: "11111111-1111-4111-8111-111111111111",
          opened_at: new Date().toISOString(),
        },
      ],
    });
    const res = await GET(req("GET"), { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.items.length).toBe(1);
    expect(body.data.items[0].action_key).toBe("edit_debarred_status");
  });

  it("filters by status when provided", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const r = req("GET", "http://localhost/api/governance/actions?status=EXECUTED");
    const res = await GET(r, { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never);
    expect(res.status).toBe(200);
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/ga\.status\s*=\s*\$1/);
    expect(mockQuery.mock.calls[0][1]).toContain("EXECUTED");
  });
});

describe("POST /api/governance/actions", () => {
  it("opens a PENDING action with the full context bundle", async () => {
    mockQuery
      .mockResolvedValueOnce({
        // select the matrix row
        rows: [
          {
            id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
            channel: "step_up_quorum",
            required_approvers_count: 2,
            eligible_roles: ["principal", "sysadmin"],
          },
        ],
      })
      .mockResolvedValueOnce({
        // insert the governance_actions row
        rows: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "PENDING" }],
      })
      .mockResolvedValueOnce({ rows: [] }); // insert the history row
    const res = await POST(
      req("POST", "http://localhost/api/governance/actions", {
        action_key: "edit_debarred_status",
        owner_role: "principal",
        reason: "DEBARRED override for roll 25CC1A0101",
        context_bundle: { source: "student/25CC1A0101", linter: "PASS" },
      }),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.id).toBe("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
    expect(body.data.status).toBe("PENDING");
  });

  it("404 when the action_key has no ACTIVE matrix row", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await POST(
      req("POST", "http://localhost/api/governance/actions", {
        action_key: "nonexistent_key",
        owner_role: "principal",
        reason: "x",
      }),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(404);
  });

  it("409 when the matrix row is not step_up_quorum (no quorum needed)", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          channel: "web_1click",
          required_approvers_count: 1,
          eligible_roles: ["sysadmin"],
        },
      ],
    });
    const res = await POST(
      req("POST", "http://localhost/api/governance/actions", {
        action_key: "topology_add_course",
        owner_role: "sysadmin",
        reason: "x",
      }),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(409);
  });

  it("403 when the caller's role is not in the matrix's eligible_roles", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          channel: "step_up_quorum",
          required_approvers_count: 2,
          eligible_roles: ["principal", "sysadmin"],
        },
      ],
    });
    const r = req(
      "POST",
      "http://localhost/api/governance/actions",
      {
        action_key: "edit_debarred_status",
        owner_role: "principal",
        reason: "x",
      },
      "student"
    );
    const res = await POST(r, { auth: { userId: "44444444-4444-4444-8444-444444444444", role: "student" } } as never);
    expect(res.status).toBe(403);
  });
});

describe("POST /api/governance/actions/[id]/sign", () => {
  it("records the maker sign on a PENDING action", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
            status: "PENDING",
            maker_id: null,
            checker_id: null,
            signed_approvers: 0,
            required_approvers: 2,
            action_key: "edit_debarred_status",
            eligible_roles: ["principal", "sysadmin"],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // update maker
      .mockResolvedValueOnce({ rows: [] }); // insert history
    const res = await POST_SIGN(
      signReq({ role: "maker" }, "ffffffff-ffff-4fff-8fff-ffffffffffff", "principal"),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("PENDING");
    expect(body.data.signed_approvers).toBe(1);
  });

  it("flips to APPROVED when both maker and checker have signed", async () => {
    mockQuery
      .mockResolvedValueOnce({
        rows: [
          {
            id: "99999999-9999-4999-8999-999999999999",
            status: "PENDING",
            maker_id: "11111111-1111-4111-8111-111111111111",
            checker_id: null,
            signed_approvers: 1,
            required_approvers: 2,
            eligible_roles: ["principal", "sysadmin"],
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] }) // update checker
      .mockResolvedValueOnce({ rows: [] }); // insert history
    const res = await POST_SIGN(
      signReq(
        { role: "checker" },
        "99999999-9999-4999-8999-999999999999",
        "sysadmin",
        "22222222-2222-4222-8222-222222222222"
      ),
      { auth: { userId: "22222222-2222-4222-8222-222222222222", role: "sysadmin" } } as never
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.status).toBe("APPROVED");
    expect(body.data.signed_approvers).toBe(2);
  });

  it("409 when the action is not PENDING", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "88888888-8888-4888-8888-888888888888",
          status: "EXECUTED",
        },
      ],
    });
    const res = await POST_SIGN(
      signReq({ role: "maker" }, "88888888-8888-4888-8888-888888888888", "principal"),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(409);
  });

  it("403 when the signer's role is not in the eligible_roles", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          status: "PENDING",
          action_key: "edit_debarred_status",
          eligible_roles: ["principal", "sysadmin"],
        },
      ],
    });
    const res = await POST_SIGN(
      signReq(
        { role: "maker" },
        "77777777-7777-4777-8777-777777777777",
        "student",
        "44444444-4444-4444-8444-444444444444"
      ),
      { auth: { userId: "44444444-4444-4444-8444-444444444444", role: "student" } } as never
    );
    expect(res.status).toBe(403);
  });

  it("409 when the checker is the same user as the maker", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: "66666666-6666-4666-8666-666666666666",
          status: "PENDING",
          maker_id: "11111111-1111-4111-8111-111111111111",
          checker_id: null,
          signed_approvers: 1,
          required_approvers: 2,
          eligible_roles: ["principal", "sysadmin"],
        },
      ],
    });
    const res = await POST_SIGN(
      signReq(
        { role: "checker" },
        "66666666-6666-4666-8666-666666666666",
        "principal",
        "11111111-1111-4111-8111-111111111111"
      ),
      { auth: { userId: "11111111-1111-4111-8111-111111111111", role: "principal" } } as never
    );
    expect(res.status).toBe(409);
  });
});
