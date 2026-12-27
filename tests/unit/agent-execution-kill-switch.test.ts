/**
 * tests/unit/agent-execution-kill-switch.test.ts — control-plane kill switch (§5).
 *
 * Locks the honesty contract:
 *   - engaging the switch records the initiating admin + reason,
 *   - engaging signals cancellation to active executions (desired_state),
 *   - the termination report distinguishes REQUESTED vs CONFIRMED vs UNRESOLVED
 *     (never reports success merely because a DB row changed),
 *   - a reason is mandatory,
 *   - an invalid agent key is rejected.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
const mockWithTransaction = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (...args: unknown[]) => mockWithTransaction(...args),
}));

const mockAddAudit = vi.fn();
vi.mock("@/lib/db", () => ({ addAudit: (...args: unknown[]) => mockAddAudit(...args) }));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));

import {
  getKillSwitchStatus,
  setKillSwitch,
  getTerminationReport,
  KillSwitchError,
} from "@/lib/agent/execution/kill-switch";

const SYSADMIN = "11111111-1111-4111-8111-111111111111";
const actor = { userId: SYSADMIN, role: "sysadmin" };

beforeEach(() => {
  mockQuery.mockReset();
  mockWithTransaction.mockReset();
  mockAddAudit.mockReset();
});

describe("kill switch — status", () => {
  it("reports not-engaged when no control row exists", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const status = await getKillSwitchStatus("global");
    expect(status.engaged).toBe(false);
    expect(status.updatedAt).toBeNull();
  });

  it("reports engaged when the control row is enabled=false", async () => {
    mockQuery.mockResolvedValue({
      rows: [{ enabled: false, disabled_at: "2026-12-27T00:00:00Z", disabled_by: SYSADMIN, reason: "incident" }],
      rowCount: 1,
    });
    const status = await getKillSwitchStatus("global");
    expect(status.engaged).toBe(true);
    expect(status.reason).toBe("incident");
  });

  it("rejects an invalid agent key", async () => {
    await expect(setKillSwitch("agent", true, "BAD KEY!", actor, "x")).rejects.toBeInstanceOf(KillSwitchError);
  });
});

describe("kill switch — engage", () => {
  it("requires a reason", async () => {
    await expect(setKillSwitch("global", true, undefined, actor, "  ")).rejects.toBeInstanceOf(KillSwitchError);
  });

  it("engaging signals cancellation to active executions and returns the count", async () => {
    // withTransaction receives a mock client.
    const client = {
      query: vi.fn((sql: string) => {
        const s = String(sql);
        if (/INSERT INTO public\.automation_controls/.test(s)) {
          return Promise.resolve({
            rows: [{ enabled: false, disabled_at: "2026-12-27T00:00:00Z", disabled_by: SYSADMIN, reason: "incident" }],
            rowCount: 1,
          });
        }
        if (/UPDATE public\.agent_executions/.test(s)) {
          return Promise.resolve({ rows: [], rowCount: 3 });
        }
        if (/INSERT INTO public\.agent_execution_events/.test(s)) {
          return Promise.resolve({ rows: [], rowCount: 3 });
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      }),
    };
    mockWithTransaction.mockImplementation(async (cb: (c: unknown) => Promise<unknown>) => cb(client));

    const result = await setKillSwitch("global", true, undefined, actor, "incident response");
    expect(result.cancellationRequested).toBe(3);
    expect(result.status.engaged).toBe(true);
    // The control upsert must record the actor + reason.
    const upsertSql = client.query.mock.calls.find((c) => /INSERT INTO public\.automation_controls/.test(String(c[0])))?.[0];
    expect(String(upsertSql)).toMatch(/disabled_by/);
    expect(String(upsertSql)).toMatch(/reason/);
  });

  it("disengaging does not signal cancellation", async () => {
    const client = {
      query: vi.fn((sql: string) => {
        if (/INSERT INTO public\.automation_controls/.test(String(sql))) {
          return Promise.resolve({
            rows: [{ enabled: true, disabled_at: null, disabled_by: null, reason: "resolved" }],
            rowCount: 1,
          });
        }
        return Promise.resolve({ rows: [], rowCount: 0 });
      }),
    };
    mockWithTransaction.mockImplementation(async (cb: (c: unknown) => Promise<unknown>) => cb(client));

    const result = await setKillSwitch("global", false, undefined, actor, "resolved");
    expect(result.cancellationRequested).toBe(0);
    expect(result.status.engaged).toBe(false);
    // No cancellation UPDATE should have run.
    const cancelCalls = client.query.mock.calls.filter((c) => /UPDATE public\.agent_executions/.test(String(c[0])));
    expect(cancelCalls).toHaveLength(0);
  });
});

describe("kill switch — termination report (honesty)", () => {
  it("distinguishes requested vs confirmed vs unresolved", async () => {
    mockQuery.mockResolvedValue({
      rows: [{ cancellation_requested: "5", termination_confirmed: "2", unresolved: "3" }],
      rowCount: 1,
    });
    // Second query: the unresolved detail list.
    mockQuery.mockResolvedValueOnce({
      rows: [{ cancellation_requested: "5", termination_confirmed: "2", unresolved: "3" }],
      rowCount: 1,
    });
    mockQuery.mockResolvedValueOnce({
      rows: [
        { id: "e-1", agent_key: "orchestrator", observed_state: "running" },
        { id: "e-2", agent_key: "orchestrator", observed_state: "queued" },
      ],
      rowCount: 2,
    });

    const report = await getTerminationReport("global");
    expect(report.cancellationRequested).toBe(5);
    expect(report.terminationConfirmed).toBe(2);
    expect(report.unresolved).toBe(3);
    expect(report.unresolvedExecutions).toHaveLength(2);
  });

  it("never reports confirmed == requested unless the plane actually confirmed", async () => {
    // 4 requested, 0 confirmed, 4 unresolved — the honest partial state.
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ cancellation_requested: "4", termination_confirmed: "0", unresolved: "4" }],
        rowCount: 1,
      })
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });

    const report = await getTerminationReport("global");
    expect(report.terminationConfirmed).toBe(0);
    expect(report.unresolved).toBe(4);
    expect(report.terminationConfirmed).not.toBe(report.cancellationRequested);
  });
});