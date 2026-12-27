/**
 * tests/unit/agent-execution-admission.test.ts — control-plane admission gate
 * (Phase 1 vertical slice).
 *
 * Locks the policy contract:
 *   - a role outside the agent boundary cannot launch (ROLE_NOT_PERMITTED),
 *   - an unknown / non-ACTIVE manifest is rejected,
 *   - the global + agent kill switches block admission (fail-closed),
 *   - delegation depth is enforced,
 *   - budgets are validated,
 *   - a permitted launch creates a durable QUEUED execution.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (...args: unknown[]) => mockQuery(...args),
}));

// Spy on the repository's create so admission tests isolate the POLICY layer
// from the SQL layer (which has its own DB-gated tests).
const mockCreateExecution = vi.fn();
vi.mock("@/lib/agent/execution/repository", async () => {
  const actual = await vi.importActual<typeof import("@/lib/agent/execution/repository")>(
    "@/lib/agent/execution/repository",
  );
  return {
    ...actual,
    createExecution: (...args: unknown[]) => mockCreateExecution(...args),
  };
});

import { admitExecution, AdmissionDeniedError } from "@/lib/agent/execution/admission";

const SYSADMIN = "11111111-1111-4111-8111-111111111111";

/** Default mock: no kill-switch rows, an ACTIVE manifest, no parent. */
function mockHappyPath() {
  mockQuery.mockImplementation((sql: string) => {
    const s = String(sql);
    if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
    if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
    if (/agent_executions/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
    return Promise.resolve({ rows: [], rowCount: 0 });
  });
  mockCreateExecution.mockResolvedValue({ id: "exec-1", observed_state: "queued", desired_state: "queued" });
}

const baseInput = {
  agentKey: "orchestrator",
  agentCategory: "role" as const,
  initiatedByUserId: SYSADMIN,
  initiatedByRole: "sysadmin",
};

beforeEach(() => {
  mockQuery.mockReset();
  mockCreateExecution.mockReset();
});

describe("admitExecution — role policy", () => {
  it("rejects a role outside the agent boundary", async () => {
    mockHappyPath();
    await expect(
      admitExecution({ ...baseInput, initiatedByRole: "student" }),
    ).rejects.toMatchObject({ code: "ROLE_NOT_PERMITTED", name: "AdmissionDeniedError" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("rejects a visitor role", async () => {
    mockHappyPath();
    await expect(
      admitExecution({ ...baseInput, initiatedByRole: "visitor" }),
    ).rejects.toMatchObject({ code: "ROLE_NOT_PERMITTED" });
  });

  it("admits a faculty role (inside AGENT_DRAFT_ROLES)", async () => {
    mockHappyPath();
    const result = await admitExecution({ ...baseInput, initiatedByRole: "faculty" });
    expect(result.execution).toBeTruthy();
    expect(mockCreateExecution).toHaveBeenCalledTimes(1);
  });
});

describe("admitExecution — manifest gate", () => {
  it("rejects an unknown agent", async () => {
    mockQuery.mockImplementation((sql: string) => {
      const s = String(sql);
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await expect(admitExecution(baseInput)).rejects.toMatchObject({ code: "AGENT_NOT_FOUND" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("rejects a non-ACTIVE (ARCHIVED) agent", async () => {
    mockQuery.mockImplementation((sql: string) => {
      const s = String(sql);
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ARCHIVED" }], rowCount: 1 });
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await expect(admitExecution(baseInput)).rejects.toMatchObject({ code: "AGENT_NOT_ACTIVE" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });
});

describe("admitExecution — kill switches (fail-closed)", () => {
  it("blocks when the global kill switch is engaged", async () => {
    mockQuery.mockImplementation((sql: string, params?: unknown[]) => {
      const s = String(sql);
      const param = String(params?.[0] ?? "");
      if (/automation_controls/i.test(s) && param === "agent_execution_kill_switch") {
        return Promise.resolve({ rows: [{ enabled: false }], rowCount: 1 });
      }
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await expect(admitExecution(baseInput)).rejects.toMatchObject({ code: "KILL_SWITCH_GLOBAL" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("blocks when the agent-specific kill switch is engaged", async () => {
    mockQuery.mockImplementation((sql: string, params?: unknown[]) => {
      const s = String(sql);
      const param = String(params?.[0] ?? "");
      if (/automation_controls/i.test(s) && param === "agent_kill_switch_orchestrator") {
        return Promise.resolve({ rows: [{ enabled: false }], rowCount: 1 });
      }
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await expect(admitExecution(baseInput)).rejects.toMatchObject({ code: "KILL_SWITCH_AGENT" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("fails closed when the control table is unreadable", async () => {
    mockQuery.mockRejectedValue(new Error("db down"));
    await expect(admitExecution(baseInput)).rejects.toMatchObject({ code: "KILL_SWITCH_GLOBAL" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });
});

describe("admitExecution — delegation depth", () => {
  it("rejects when the parent chain already hit the depth ceiling", async () => {
    // Model a real parent chain: p-1 → p-2 → p-3 → p-4 → null. Starting from
    // p-1 the walk visits p-1,p-2,p-3,p-4 (depth 4) which exceeds the ceiling
    // of 3. Each lookup returns a DISTINCT parent so the walk terminates
    // naturally (the cycle guard is safety, not the stop condition here).
    const chain: Record<string, string | null> = {
      "p-1": "p-2",
      "p-2": "p-3",
      "p-3": "p-4",
      "p-4": null,
    };
    mockQuery.mockImplementation((sql: string, params?: unknown[]) => {
      const s = String(sql);
      const id = String(params?.[0] ?? "");
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
      if (/FROM public\.agent_executions WHERE id/i.test(s)) {
        const parent = id in chain ? chain[id] : null;
        return Promise.resolve({ rows: [{ parent_execution_id: parent }], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    await expect(
      admitExecution({ ...baseInput, parentExecutionId: "p-1", budget: { delegationDepth: 3 } }),
    ).rejects.toMatchObject({ code: "DELEGATION_DEPTH_EXCEEDED" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("admits a delegation under the depth ceiling", async () => {
    // p-1 → null (depth 1), ceiling 5 → admitted.
    mockQuery.mockImplementation((sql: string, params?: unknown[]) => {
      const s = String(sql);
      const id = String(params?.[0] ?? "");
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
      if (/FROM public\.agent_executions WHERE id/i.test(s)) {
        return Promise.resolve({ rows: [{ parent_execution_id: id === "p-1" ? null : null }], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    const result = await admitExecution({ ...baseInput, parentExecutionId: "p-1", budget: { delegationDepth: 5 } });
    expect(result.delegated).toBe(true);
    expect(result.delegationDepth).toBe(1);
  });
});

describe("admitExecution — budget validation", () => {
  it("rejects a non-positive token budget", async () => {
    mockHappyPath();
    await expect(
      admitExecution({ ...baseInput, budget: { tokens: 0 } }),
    ).rejects.toMatchObject({ code: "INVALID_BUDGET" });
    expect(mockCreateExecution).not.toHaveBeenCalled();
  });

  it("rejects a negative cost budget", async () => {
    mockHappyPath();
    await expect(
      admitExecution({ ...baseInput, budget: { costNuc: -1 } }),
    ).rejects.toMatchObject({ code: "INVALID_BUDGET" });
  });
});

describe("admitExecution — happy path", () => {
  it("creates a durable QUEUED execution for a permitted launch", async () => {
    mockHappyPath();
    const result = await admitExecution(baseInput);
    expect(result.execution.observed_state).toBe("queued");
    expect(result.delegated).toBe(false);
    expect(mockCreateExecution).toHaveBeenCalledTimes(1);
    const createArg = mockCreateExecution.mock.calls[0][0] as { initialState: string; agentKey: string };
    expect(createArg.initialState).toBe("queued");
    expect(createArg.agentKey).toBe("orchestrator");
  });

  it("marks a launch with a parent as delegated", async () => {
    mockHappyPath();
    // Depth chain: parent has no parent (depth 1).
    mockQuery.mockImplementation((sql: string) => {
      const s = String(sql);
      if (/automation_controls/i.test(s)) return Promise.resolve({ rows: [], rowCount: 0 });
      if (/agent_manifests/i.test(s)) return Promise.resolve({ rows: [{ agent_key: "orchestrator", status: "ACTIVE" }], rowCount: 1 });
      if (/FROM public\.agent_executions WHERE id/i.test(s)) {
        return Promise.resolve({ rows: [{ parent_execution_id: null }], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    });
    const result = await admitExecution({ ...baseInput, parentExecutionId: "p-1" });
    expect(result.delegated).toBe(true);
    expect(result.delegationDepth).toBe(1);
  });
});