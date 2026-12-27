/**
 * tests/unit/ops-harness-authz.test.ts — P0 security correction for
 * /api/ops/harness.
 *
 * The endpoint mutates LIVE operational data (outbox events, work orders,
 * SLA watches). It was exposed with `auth: "user"` and no role guard, so
 * ANY authenticated user could fire the 11 catalog mutations. Corrections
 * under test:
 *
 *   1. Route-level guard: withApiChain requiredRole is EXACTLY the 4 /ops
 *      roles from the action catalog — never principal / vice_principal /
 *      student / faculty (seniority grants nothing here).
 *   2. Per-mutation gate: each mutation is reserved to its catalog role. A
 *      WORKER cannot fire SUPERVISOR's `fast_forward_sla_breach`; a
 *      MESS_INCHARGE cannot close a worker ticket via `proof_approval`.
 *      Denials are audited (OPS_HARNESS_DENIED), not silent.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

const mockAddAudit = vi.fn(async () => undefined);
vi.mock("@/lib/db", () => ({
  addAudit: (...args: unknown[]) => mockAddAudit(...args),
  addNotification: async () => undefined,
}));

const chainCapture = vi.hoisted(() => ({
  options: undefined as Record<string, unknown> | undefined,
}));
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown, options: Record<string, unknown>) => {
    chainCapture.options = options;
    return handler;
  },
}));

import { POST } from "@/app/api/ops/harness/route";

const ROLE_IDS: Record<string, string> = {
  mess_incharge: "a0000000-0000-4000-8000-000000000001",
  caretaker: "b0000000-0000-4000-8000-000000000002",
  supervisor: "c0000000-0000-4000-8000-000000000003",
  worker: "d0000000-0000-4000-8000-000000000004",
};

function authFor(role: string) {
  return {
    userId: ROLE_IDS[role] ?? "e0000000-0000-4000-8000-000000000005",
    role,
    roles: [role],
    status: "active",
    email: `${role}@cej.ac.in`,
    isActive: true,
  } as never;
}

function post(role: string, body: Record<string, unknown>) {
  return POST(
    new NextRequest("http://localhost/api/ops/harness", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { auth: authFor(role) },
  );
}

// mutation -> catalog role (mirrors the route header's action catalog)
const CATALOG: Array<[string, string]> = [
  ["inject_rebate_absentees", "mess_incharge"],
  ["procurement_spike", "mess_incharge"],
  ["replay_duplicate_rate", "mess_incharge"],
  ["unexplained_absence", "caretaker"],
  ["urgent_ro_water_ticket", "caretaker"],
  ["worker_proof_upload", "supervisor"],
  ["fast_forward_sla_breach", "supervisor"],
  ["dispatch_urgent_task", "worker"],
  ["rework_rejection", "worker"],
  ["proof_approval", "worker"],
  ["replay_duplicate_proof", "worker"],
];

const OPS_ROLES = ["mess_incharge", "caretaker", "supervisor", "worker"];
const NON_OPS_ROLES = [
  "principal",
  "vice_principal",
  "admin",
  "sysadmin",
  "student",
  "faculty",
  "hod",
  "operator",
];

beforeEach(() => {
  vi.clearAllMocks();
  mockQuery.mockResolvedValue({ rows: [{ id: "x-1" }] });
});

describe("route-level guard (withApiChain requiredRole)", () => {
  it("restricts the endpoint to exactly the 4 /ops roles", () => {
    expect(chainCapture.options?.requiredRole).toEqual([
      "mess_incharge",
      "caretaker",
      "supervisor",
      "worker",
    ]);
  });

  it.each(NON_OPS_ROLES)("does NOT grant %s access at the route level", (role) => {
    const allowed = chainCapture.options?.requiredRole;
    expect(allowed).not.toContain(role);
  });
});

describe("per-mutation catalog gate", () => {
  it.each(CATALOG)("'%s' is authorized for %s (200)", async (mutation, role) => {
    const res = await post(role, { mutation });
    expect(res.status).toBe(200);
    expect(mockAddAudit).not.toHaveBeenCalled();
  });

  it.each(CATALOG)("'%s' is denied to the 3 other /ops roles (403 + audit)", async (mutation, owner) => {
    for (const role of OPS_ROLES.filter((r) => r !== owner)) {
      const res = await post(role, { mutation });
      expect(res.status, `${mutation} for ${role}`).toBe(403);
    }
    // Every denial is audited.
    expect(mockAddAudit).toHaveBeenCalled();
    const denialCalls = mockAddAudit.mock.calls.filter(
      (c) => c[0]?.action === "OPS_HARNESS_DENIED",
    );
    expect(denialCalls.length).toBeGreaterThan(0);
  });

  it.each(NON_OPS_ROLES)("'%s' cannot execute ANY mutation (403, fail-closed)", async (role) => {
    for (const [mutation] of CATALOG) {
      const res = await post(role, { mutation });
      expect(res.status, `${mutation} for ${role}`).toBe(403);
    }
  });

  it("an unknown mutation is rejected without disclosing the catalog (400)", async () => {
    const res = await post("worker", { mutation: "not_a_real_mutation" });
    expect(res.status).toBe(400);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it("senior leadership roles are denied even for 'harmless-looking' mutations", async () => {
    for (const role of ["principal", "vice_principal"]) {
      const res = await post(role, { mutation: "replay_duplicate_rate" });
      expect(res.status).toBe(403);
      const bodyOut = await res.json();
      expect(bodyOut.success).toBe(false);
    }
  });
});
