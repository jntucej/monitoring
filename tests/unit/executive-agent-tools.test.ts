/**
 * tests/unit/executive-agent-tools.test.ts — Principal + Vice Principal
 * agent capability profile over the shared gateway.
 *
 * Proves (per the architectural constraint): the two roles share ONE agent
 * runtime, tool registry, and mission/draft infrastructure, but their
 * EFFECTIVE CAPABILITY SETS ARE RESOLVED INDEPENDENTLY:
 *   - Principal read/prepare tools are NOT invocable by vice_principal
 *   - Vice Principal read/prepare tools are NOT invocable by principal
 *   - admin/sysadmin (operator surface) may invoke both families
 *   - every other role fails closed
 * Plus: draft actions are confirmation-bound (never executed here),
 * evidence-backed (a cited ticket must exist), and role-scoped in their
 * queries (each role sees its OWN approval stage, not the other's).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

const mockHasActiveDelegation = vi.fn(async () => ({ active: false, delegationId: null }));
vi.mock("@/lib/institutional/workflow", () => ({
  hasActiveDelegation: (...args: unknown[]) => mockHasActiveDelegation(...args),
}));
vi.mock("@/lib/db", () => ({
  addAudit: async () => undefined,
  addNotification: async () => undefined,
  query: (...args: unknown[]) => mockQuery(...args),
}));

import {
  canInvokeAgentTool,
  PRINCIPAL_READ_TOOLS,
  PRINCIPAL_PREPARE_TOOLS,
  VP_READ_TOOLS,
  VP_PREPARE_TOOLS,
} from "../../../model-runtime/permission-engine";
import { executeAgentTool } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

function auth(role: string, id = `u-${role}`): AuthContext {
  return {
    userId: id,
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

beforeEach(() => {
  vi.clearAllMocks();
  mockQuery.mockResolvedValue({ rows: [] });
  mockHasActiveDelegation.mockResolvedValue({ active: false, delegationId: null });
});

// ── 1. Capability-set isolation (the core architectural constraint) ─────

describe("capability-set isolation", () => {
  it.each(PRINCIPAL_READ_TOOLS as unknown as string[])(
    "principal read tool '%s' is denied to vice_principal",
    (tool) => {
      expect(canInvokeAgentTool("vice_principal", tool as never)).toBe(false);
    },
  );

  it.each(PRINCIPAL_PREPARE_TOOLS as unknown as string[])(
    "principal prepare tool '%s' is denied to vice_principal",
    (tool) => {
      expect(canInvokeAgentTool("vice_principal", tool as never)).toBe(false);
    },
  );

  it.each(VP_READ_TOOLS as unknown as string[])(
    "VP read tool '%s' is denied to principal",
    (tool) => {
      expect(canInvokeAgentTool("principal", tool as never)).toBe(false);
    },
  );

  it.each(VP_PREPARE_TOOLS as unknown as string[])(
    "VP prepare tool '%s' is denied to principal",
    (tool) => {
      expect(canInvokeAgentTool("principal", tool as never)).toBe(false);
    },
  );

  it.each([
    "faculty",
    "hod",
    "student",
    "staff",
    "operator",
    "supervisor",
    "mess_incharge",
    "caretaker",
    "worker",
    "dean",
    "oie",
    "exam_branch",
  ] as const)("role '%s' fails closed on both executive families", (role) => {
    for (const t of [...PRINCIPAL_READ_TOOLS, ...VP_READ_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(false);
    }
    for (const t of [...PRINCIPAL_PREPARE_TOOLS, ...VP_PREPARE_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(false);
    }
  });

  it.each(["admin", "sysadmin"] as const)("%s (operator surface) may invoke both families", (role) => {
    for (const t of [...PRINCIPAL_READ_TOOLS, ...VP_READ_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(true);
    }
    for (const t of [...PRINCIPAL_PREPARE_TOOLS, ...VP_PREPARE_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(true);
    }
  });

  it.each(["principal"] as const)("principal may invoke its own family", (role) => {
    for (const t of [...PRINCIPAL_READ_TOOLS, ...PRINCIPAL_PREPARE_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(true);
    }
  });

  it.each(["vice_principal"] as const)("vice_principal may invoke its own family", (role) => {
    for (const t of [...VP_READ_TOOLS, ...VP_PREPARE_TOOLS] as string[]) {
      expect(canInvokeAgentTool(role, t as never), `${role} → ${t}`).toBe(true);
    }
  });
});

// ── 2. Gateway execution: role-scoped queues, draft semantics ──────────

describe("gateway execution", () => {
  it("principal dashboard queries the PRINCIPAL stage, not VP's", async () => {
    mockQuery.mockImplementation((sql: string) => {
      if (sql.includes("current_stage = $1")) {
        return Promise.resolve({ rows: [{ pending: "3", escalated: "1", overdue: "1" }] });
      }
      return Promise.resolve({ rows: [] });
    });
    const res = await executeAgentTool(auth("principal"), "get_principal_dashboard");
    expect(res.ok).toBe(true);
    const data = res.data as { ok: boolean; data: { counts: { pending: number }; }; };
    expect(data.ok).toBe(true);
    expect(data.data.counts.pending).toBe(3);
    // The stage parameter for the count query was 'principal'.
    const stageCall = mockQuery.mock.calls.find((c) => String(c[0]).includes("current_stage = $1"));
    expect(stageCall?.[1]).toEqual(["principal"]);
  });

  it("VP pending approvals query the VICE_PRINCIPAL stage", async () => {
    const res = await executeAgentTool(auth("vice_principal"), "get_vp_pending_approvals", {});
    expect(res.ok).toBe(true);
    const call = mockQuery.mock.calls.find((c) =>
      String(c[0]).includes("current_stage = 'vice_principal'"),
    );
    expect(call, "a vice_principal-stage query was issued").toBeTruthy();
  });

  it("cross-role isolation at execution: VP invoking a principal tool is rejected", async () => {
    const res = await executeAgentTool(auth("vice_principal"), "get_principal_dashboard");
    expect(res.ok).toBe(false);
    expect((res.data as { error: string }).error).toBe("FORBIDDEN");
  });

  it("cross-role isolation at execution: principal invoking a VP tool is rejected", async () => {
    const res = await executeAgentTool(auth("principal"), "get_vp_bridge");
    expect(res.ok).toBe(false);
    expect((res.data as { error: string }).error).toBe("FORBIDDEN");
  });

  it("student invoking an executive tool is rejected", async () => {
    const res = await executeAgentTool(auth("student"), "get_vp_dashboard");
    expect(res.ok).toBe(false);
  });
});

// ── 3. VP context reflects live delegation (never cached/assumed) ──────

describe("vp context + delegation", () => {
  it("reports vp_delegated_active=false with no live delegation", async () => {
    mockHasActiveDelegation.mockResolvedValue({ active: false, delegationId: null });
    const res = await executeAgentTool(auth("vice_principal"), "get_vp_context");
    const data = res.data as { ok: boolean; data: { vp_delegated_active: boolean; stage: string } };
    expect(data.ok).toBe(true);
    expect(data.data.vp_delegated_active).toBe(false);
    expect(data.data.stage).toBe("vice_principal");
    // The delegation check was actually consulted for this user.
    expect(mockHasActiveDelegation).toHaveBeenCalled();
  });

  it("reports vp_delegated_active=true when a live delegation exists", async () => {
    mockHasActiveDelegation.mockResolvedValue({ active: true, delegationId: "d-1" });
    const res = await executeAgentTool(auth("vice_principal"), "get_vp_context");
    const data = res.data as { data: { vp_delegated_active: boolean } };
    expect(data.data.vp_delegated_active).toBe(true);
  });
});

// ── 4. Draft actions: confirmation-bound, evidence-backed ──────────────

describe("draft actions", () => {
  it("prepare_vp_escalation rejects a thin note (no fabricated escalation)", async () => {
    const res = await executeAgentTool(
      auth("vice_principal"),
      "prepare_vp_escalation",
      { note: "urgent" },
    );
    const out = res.data as { ok: boolean; reason: string };
    expect(res.ok).toBe(true); // tool ran; the OUTCOME is a rejection
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("NOTE_TOO_SHORT");
  });

  it("prepare_vp_escalation verifies the cited ticket exists (evidence-backed)", async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ ticket_number: "T-100", status: "PENDING", workflow_type: "exam" }],
    });
    const res = await executeAgentTool(auth("vice_principal"), "prepare_vp_escalation", {
      note: "Exam access exception needs principal sign-off before Friday's window.",
      ticket_id: "T-100",
      requested_decision: "approve",
    });
    const out = res.data as { ok: boolean; draft?: { endpoint: string; requires_confirmation: boolean; approval_chain: string[] } };
    expect(out.ok).toBe(true);
    expect(out.draft?.endpoint).toBe("/api/vp/bridge");
    expect(out.draft?.requires_confirmation).toBe(true);
    expect(out.draft?.approval_chain).toEqual(["vice_principal"]);
  });

  it("prepare_vp_escalation fails closed when the cited ticket does not exist", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await executeAgentTool(auth("vice_principal"), "prepare_vp_escalation", {
      note: "This cites a ticket that does not exist on the books.",
      ticket_id: "GHOST-1",
    });
    const out = res.data as { ok: boolean; reason: string };
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("TICKET_NOT_FOUND");
    expect(res.draft, "no draft card is emitted for unverified evidence").toBeUndefined();
  });

  it("prepare_principal_lockdown approve draft is PATCH + confirmation-bound", async () => {
    const res = await executeAgentTool(auth("principal"), "prepare_principal_lockdown", {
      action: "approve",
      rule_id: "rule-1",
    });
    const out = res.data as { ok: boolean; draft?: { endpoint: string; method: string; requires_confirmation: boolean } };
    expect(out.ok).toBe(true);
    expect(out.draft?.endpoint).toBe("/api/admin/lockdown");
    expect(out.draft?.method).toBe("PATCH");
    expect(out.draft?.requires_confirmation).toBe(true);
    expect(res.draft?.approval_chain).toEqual(["principal"]);
  });

  it("prepare_principal_lockdown initiate requires a public message (no silent lockdown)", async () => {
    const res = await executeAgentTool(auth("principal"), "prepare_principal_lockdown", {
      action: "initiate",
    });
    const out = res.data as { ok: boolean; reason: string };
    expect(out.ok).toBe(false);
    expect(out.reason).toBe("MISSING_PUBLIC_MESSAGE");
  });

  it("prepare_principal_delegation caps the window at 90 days and fails closed on missing fields", async () => {
    const bad = await executeAgentTool(auth("principal"), "prepare_principal_delegation", {});
    expect((bad.data as { ok: boolean }).ok).toBe(false);

    const capped = await executeAgentTool(auth("principal"), "prepare_principal_delegation", {
      delegatee_id: "u-vp",
      role: "vice_principal",
      expiry_days: 500,
    });
    const out = capped.data as { ok: boolean; draft?: { payload: { expiryDays: number } } };
    expect(out.ok).toBe(true);
    expect(out.draft?.payload.expiryDays).toBe(90);
  });

  it("a VP cannot prepare principal-only drafts (delegation/lockdown)", async () => {
    for (const t of ["prepare_principal_delegation", "prepare_principal_lockdown", "prepare_principal_policy_publication"] as const) {
      const res = await executeAgentTool(auth("vice_principal"), t, {});
      expect(res.ok, t).toBe(false);
      expect((res.data as { error: string }).error).toBe("FORBIDDEN");
    }
  });
});

// ── 5. Read tools fail soft but stay honest (no fabricated numbers) ────

describe("read tools stay honest when data is absent", () => {
  it("principal emergency status reports zero/empty, not invented state", async () => {
    const res = await executeAgentTool(auth("principal"), "get_principal_emergency_status");
    const data = res.data as { ok: boolean; data: { activeLockdowns: unknown[]; unresolvedAlerts: unknown[]; muster: { active: boolean } } };
    expect(data.ok).toBe(true);
    expect(data.data.activeLockdowns).toEqual([]);
    expect(data.data.unresolvedAlerts).toEqual([]);
    expect(data.data.muster.active).toBe(false);
  });

  it("vp bridge with no flags reports zero unresolved", async () => {
    const res = await executeAgentTool(auth("vice_principal"), "get_vp_bridge");
    const data = res.data as { ok: boolean; data: { unresolved: number } };
    expect(data.ok).toBe(true);
    expect(data.data.unresolved).toBe(0);
  });

  it("every read tool carries source attribution (module + retrievedAt)", async () => {
    for (const t of [...PRINCIPAL_READ_TOOLS, ...VP_READ_TOOLS] as string[]) {
      const res = await executeAgentTool(
        t.startsWith("get_vp_") ? auth("vice_principal") : auth("principal"),
        t as never,
      );
      const d = res.data as { ok: boolean; source?: { module: string; retrievedAt: string } };
      expect(d.ok, `${t} ok`).toBe(true);
      expect(d.source?.module, `${t} source.module`).toBeTruthy();
      expect(d.source?.retrievedAt, `${t} source.retrievedAt`).toBeTruthy();
    }
  });
});
