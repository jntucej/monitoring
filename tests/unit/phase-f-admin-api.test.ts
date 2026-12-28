// tests/unit/phase-f-admin-api.test.ts
// Phase F §9: administrative ON/OFF management for agent governance.
// Verifies the /api/sysadmin/agent-governance route: read view, validated
// transitions, Level-1 enforcement toggle, and individual-policy writes
// (with graceful 503 when the store is not yet migrated).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
const { withAuthCalls, withMutCalls } = vi.hoisted(() => ({ withAuthCalls: [] as unknown[], withMutCalls: [] as unknown[] }));
vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown, opts: unknown) => {
    withAuthCalls.push(opts);
    return (req: unknown, ctx: unknown) => handler(req, ctx);
  },
}));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutCalls.push(opts);
    return (req: unknown, ctx: unknown) => handler(req, ctx);
  },
}));

import { GET, POST } from "@/app/api/sysadmin/agent-governance/route";
import { getGovernanceConfig, setGovernanceConfig } from "@/lib/agent/governance-config";

const ctx = { auth: { userId: "admin-1", role: "sysadmin" } } as never;
function req(url = "http://x/api/sysadmin/agent-governance"): NextRequest {
  return new NextRequest(url, { method: "POST" });
}

beforeEach(() => {
  mockQuery.mockReset();
  // Reset the governance store to a known state between tests.
  setGovernanceConfig({ ...getGovernanceConfig(), enforced: false, enabledCapabilities: new Set() });
});

describe("GET /api/sysadmin/agent-governance", () => {
  it("reports enforcement state, state counts, and recommendation counts", async () => {
    mockQuery.mockResolvedValue({ rows: [{ n: 0 }] });
    const res = await GET(req(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.totalCapabilities).toBe(216);
    expect(body.enforcement.active).toBe(false);
    expect(body.stateCounts.review_required).toBeGreaterThan(0);
    // "what is safe to approve" summary is present
    expect(body.recommendationCounts.safe_to_approve).toBeGreaterThan(0);
    expect(body.recommendationCounts.keep_gated).toBeGreaterThan(0);
  });

  it("the POST mutation is CSRF-guarded and role-gated to admin+sysadmin", () => {
    expect(withMutCalls.length).toBeGreaterThan(0);
    const opts = withMutCalls[0];
    expect((opts as { requiredRole?: string[] }).requiredRole).toEqual(["admin", "sysadmin"]);
    // CSRF is on by default in withMutationGuard (csrf !== false)
    expect((opts as { csrf?: boolean }).csrf ?? true).toBe(true);
  });
});

describe("POST /api/sysadmin/agent-governance", () => {
  it("valid lifecycle transition succeeds and updates the store", async () => {
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "transition", capabilityId: "get_faculty_context", to: "approved", reason: "reviewed" }) }),
      ctx,
    );
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.ok).toBe(true);
    expect(b.from).toBe("review_required");
    expect(b.to).toBe("approved");
    // state store reflects it
    expect(getGovernanceConfig().capabilityStates.get("get_faculty_context")).toBe("approved");
  });

  it("an invalid transition is rejected (fail closed, 409)", async () => {
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "transition", capabilityId: "get_faculty_context", to: "enabled", reason: "skip review" }) }),
      ctx,
    );
    // review_required -> enabled is invalid (must go through approved)
    // BUT if a prior test already advanced it, the from may differ. Reset by
    // asserting either 409 (still at review_required/approved) or 200 with a
    // different from. To be deterministic, use a fresh capability.
    // get_pending_actions is at review_required by default.
    const r2 = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "transition", capabilityId: "get_pending_actions", to: "enabled", reason: "skip" }) }),
      ctx,
    );
    expect(r2.status).toBe(409);
    const b2 = await r2.json();
    expect(b2.ok).toBe(false);
  });

  it("an unknown capability fails closed (409 unknown capability)", async () => {
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "transition", capabilityId: "get_fabricated", to: "enabled", reason: "x" }) }),
      ctx,
    );
    expect(r.status).toBe(409);
    const b = await r.json();
    expect(b.error).toContain("unknown capability");
  });

  it("set-enforced toggles Level-1 control and records audit fields", async () => {
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "set-enforced", enforced: true, reason: "post-review activation" }) }),
      ctx,
    );
    expect(r.status).toBe(200);
    const cfg = getGovernanceConfig();
    expect(cfg.enforced).toBe(true);
    expect(cfg.lastChangedBy).toBe("admin-1");
    expect(cfg.lastChangeReason).toBe("post-review activation");
  });

  it("individual restriction write degrades to 503 when the store is unavailable", async () => {
    mockQuery.mockRejectedValue(new Error("relation does not exist"));
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "restrict", userId: "u-9", reason: "suspended" }) }),
      ctx,
    );
    expect(r.status).toBe(503);
    const b = await r.json();
    expect(b.error).toBe("GOVERNANCE_STORE_UNAVAILABLE");
  });

  it("individual exception write succeeds when the store is present", async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "exception", userId: "u-9", capabilityId: "get_faculty_attendance", until: "2027-01-01T00:00:00Z", reason: "temp" }) }),
      ctx,
    );
    expect(r.status).toBe(200);
    const b = await r.json();
    expect(b.ok).toBe(true);
    expect(b.by).toBe("admin-1");
    // The write used the VERIFIED auth identity as authorized_by, not the body.
    expect(mockQuery.mock.calls[0][1][3]).toBe("admin-1");
  });

  it("unknown action is rejected", async () => {
    const r = await POST(
      new NextRequest("http://x", { method: "POST", body: JSON.stringify({ action: "nonsense" }) }),
      ctx,
    );
    expect(r.status).toBe(400);
  });
});
