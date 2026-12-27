/**
 * tests/unit/executive-inbox-route.test.ts — the shared action-inbox BFF.
 *
 * /api/executive/ai/inbox must:
 *   1. Fail closed to roles outside principal/vice_principal/admin/sysadmin
 *      (the route-level requiredRole guard; tested via the captured option).
 *   2. Resolve the task set server-side PER ROLE — a vice_principal gets the
 *      VP queue (vice_principal stage), a principal gets the principal
 *      queue. The two roles never share a task set.
 *   3. Stay read-only: no mutation path in the handler.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/db", () => ({
  addAudit: async () => undefined,
  addNotification: async () => undefined,
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/institutional/workflow", () => ({
  hasActiveDelegation: async () => ({ active: false, delegationId: null }),
}));

// Capture the withApiChain options (the route-level role guard) and run the
// handler directly, mirroring tests/unit/ops-harness-authz.test.ts.
const chainCapture = vi.hoisted(() => ({
  options: undefined as Record<string, unknown> | undefined,
}));
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown, options: Record<string, unknown>) => {
    chainCapture.options = options;
    return handler;
  },
}));

import { GET } from "@/app/api/executive/ai/inbox/route";
import type { AuthContext } from "@/lib/authContext";

function auth(role: string): AuthContext {
  return {
    userId: `u-${role}`,
    role,
    roles: [role],
    status: "active",
    email: `${role}@cej.ac.in`,
    uniqueId: null,
    loginIdentifier: `${role}@cej.ac.in`,
    gateId: null,
    departmentId: null,
    employeeId: null,
    passwordMustChange: false,
    handle: null,
    supervisedGates: null,
    isActive: true,
  } as AuthContext;
}

function run(role: string) {
  return GET(new NextRequest("http://localhost/api/executive/ai/inbox"), {
    auth: auth(role),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mockQuery.mockResolvedValue({ rows: [] });
});

describe("route-level guard", () => {
  it("restricts the inbox to the executive/operator roles only", () => {
    expect(chainCapture.options?.requiredRole).toEqual([
      "principal",
      "vice_principal",
      "admin",
      "sysadmin",
    ]);
  });

  it.each(["student", "faculty", "hod", "operator", "supervisor", "mess_incharge"])(
    "does NOT grant %s access",
    (role) => {
      expect(chainCapture.options?.requiredRole).not.toContain(role as never);
    },
  );
});

describe("role-resolved task sets", () => {
  it("vice_principal resolves the VP queue (vice_principal stage)", async () => {
    const res = await run("vice_principal");
    expect(res.status).toBe(200);
    const bodyOut = await res.json();
    expect(bodyOut.success).toBe(true);
    expect(bodyOut.data.role).toBe("vice_principal");
    // The VP approval query must target the vice_principal stage — verify the
    // SQL that actually ran (not just the response shape).
    const stageQuery = mockQuery.mock.calls.find((c) =>
      String(c[0]).includes("current_stage = 'vice_principal'"),
    );
    expect(stageQuery, "a vice_principal-stage query must have been issued").toBeTruthy();
  });

  it("principal resolves the principal queue, not the VP's", async () => {
    const res = await run("principal");
    expect(res.status).toBe(200);
    const bodyOut = await res.json();
    expect(bodyOut.data.role).toBe("principal");
    const stageQuery = mockQuery.mock.calls.find((c) =>
      String(c[0]).includes("current_stage IN ('principal','warden_or_principal')"),
    );
    expect(stageQuery, "a principal-stage query must have been issued").toBeTruthy();
    // And the VP-stage literal must NOT appear in the principal's queries.
    const vpLiteral = mockQuery.mock.calls.find((c) =>
      String(c[0]).includes("current_stage = 'vice_principal'"),
    );
    expect(vpLiteral).toBeUndefined();
  });

  it("empty queues return zero items (no fabricated tasks)", async () => {
    for (const role of ["principal", "vice_principal"]) {
      const res = await run(role);
      const bodyOut = await res.json();
      expect(bodyOut.data.items, role).toEqual([]);
      expect(bodyOut.data.count, role).toBe(0);
    }
  });

  it("populated approval queues surface as inbox items with decision endpoints", async () => {
    mockQuery.mockImplementation((sql: string) => {
      if (sql.includes("current_stage = 'vice_principal'")) {
        return Promise.resolve({
          rows: [
            {
              ticket_number: "T-200",
              workflow_type: "exam",
              reason: "Exam access exception",
              status: "PENDING",
              sla_deadline: null,
              student_name: "S. Student",
              created_at: new Date().toISOString(),
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    });
    const res = await run("vice_principal");
    const bodyOut = await res.json();
    expect(bodyOut.data.count).toBeGreaterThanOrEqual(1);
    const item = bodyOut.data.items.find((i: { id: string }) => i.id === "T-200");
    expect(item).toBeTruthy();
    expect(item.kind).toBe("approval");
    expect(item.missionKey).toBe("vp-approval:T-200");
  });
});
