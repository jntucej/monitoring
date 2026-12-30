import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
const mockTxQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: async (cb: (c: unknown) => unknown) => cb({ query: mockQuery }),
}));

vi.mock("@/lib/kernel/outbox", () => ({
  withOutboxTransaction: vi.fn(
    async (fn: (tx: { query: unknown }) => Promise<unknown>) =>
      fn({ query: mockTxQuery }),
  ),
}));

const mockReconcile = vi.fn(async () => ({
  detected: 0,
  created: 0,
  reaffirmed: 0,
  resolved: 0,
  assigned: 0,
  notified: 0,
}));
const mockLogEvent = vi.fn(async () => {});
vi.mock("@/lib/integrity/reconcile", () => ({
  reconcileIntegrity: (...a: unknown[]) => mockReconcile(...a),
  logIssueEvent: (...a: unknown[]) => mockLogEvent(...a),
}));

import {
  assertCanModifyIssue,
  wireIssue,
  forwardIssue,
  wireTargetsForRule,
  type IssueRow,
} from "@/lib/integrity/wire";
import type { AuthContext } from "@/lib/authContext";

const auth = (role: string, userId = "u-1"): AuthContext =>
  ({ role, userId, sessionVersion: 1 }) as unknown as AuthContext;

const issue: IssueRow = {
  id: "11111111-1111-1111-1111-111111111111",
  rule: "I-10-missing-department-workplace",
  entity_type: "user/persons",
  entity_id: "22222222-2222-2222-2222-222222222222",
  severity: "medium",
  status: "OPEN",
  owner_role: "hod",
  owner_scope: "CSE",
  evidence: {},
};

beforeEach(() => {
  mockQuery.mockReset();
  mockTxQuery.mockReset();
  mockReconcile.mockClear();
  mockLogEvent.mockClear();
});

describe("wire allowlist", () => {
  it("exposes only deterministic targets per rule; judgment rules are forward-only", () => {
    expect(wireTargetsForRule("I-10-missing-department-workplace")).toEqual(["department"]);
    expect(wireTargetsForRule("I-03-missing-current-enrollment")).toEqual(["class-enrollment"]);
    expect(wireTargetsForRule("I-14-duplicate-active-slot")).toEqual(["slot-deactivate"]);
    expect(wireTargetsForRule("I-13-faculty-subject-mismatch")).toEqual([]); // forward-only
    expect(wireTargetsForRule("I-06-class-roster-drift")).toEqual([]); // forward-only
  });

  it("unknown rules have no wireable targets", () => {
    expect(wireTargetsForRule("BOGUS")).toEqual([]);
  });
});

describe("assertCanModifyIssue", () => {
  it("privileged roles pass without scope resolution", async () => {
    await expect(assertCanModifyIssue(issue, auth("admin"))).resolves.toBeUndefined();
    await expect(assertCanModifyIssue(issue, auth("sysadmin"))).resolves.toBeUndefined();
  });

  it("non-owner roles are rejected (notification grants no access)", async () => {
    await expect(assertCanModifyIssue(issue, auth("faculty", "f-1"))).rejects.toThrow(
      "FORBIDDEN",
    );
  });

  it("owner role with matching live department scope passes", async () => {
    // caller lookup: users.department_id (text code) = CSE
    mockQuery
      .mockResolvedValueOnce({
        rows: [{ code: "CSE" }], // dept lookup (returns the code)
      })
      .mockResolvedValueOnce({ rows: [] }); // hostel blocks (none)
    await expect(assertCanModifyIssue(issue, auth("hod"))).resolves.toBeUndefined();
  });

  it("owner role with OUT-OF-SCOPE department is rejected", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ code: "ECE" }] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(assertCanModifyIssue(issue, auth("hod"))).rejects.toThrow("FORBIDDEN");
  });

  it("unscoped issues accept any holder of the owner role", async () => {
    const unscoped = { ...issue, owner_scope: null };
    mockQuery
      .mockResolvedValueOnce({ rows: [{ code: null }] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(assertCanModifyIssue(unscoped, auth("hod"))).resolves.toBeUndefined();
  });
});

describe("wireIssue (verification-driven)", () => {
  it("refuses a non-allowlisted target instead of writing blind", async () => {
    await expect(
      wireIssue({ ...issue, rule: "I-13-faculty-subject-mismatch" }, { kind: "department", code: "CSE" } as never, auth("admin")),
    ).rejects.toThrow("TARGET_NOT_ALLOWED");
  });

  it("rejects a value that does not exist (no phantom wiring)", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // resolveDepartmentUuid → no such code
    await expect(
      wireIssue(issue, { kind: "department", code: "ZZZ" }, auth("admin")),
    ).rejects.toThrow("VALUE_NOT_FOUND");
  });

  it("writes inside the outbox transaction and only reports RESOLVED when the detector is clean", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ code: "CSE" }] }) // resolveDepartmentCode
      .mockResolvedValueOnce({ rows: [{ ...issue, status: "RESOLVED" }] }); // post-check getIssue
    mockTxQuery
      .mockResolvedValueOnce({ rows: [] }) // UPDATE users
      .mockResolvedValueOnce({ rows: [] }); // student_details row check (none)
    const res = await wireIssue(issue, { kind: "department", code: "cse" }, auth("admin"));
    // The domain write ran through the transaction mock.
    expect(mockTxQuery).toHaveBeenCalled();
    const firstSql = String(mockTxQuery.mock.calls[0][0]);
    expect(firstSql).toContain("UPDATE public.users SET department_id");
    // Verification: reconcile was re-run scoped to the entity.
    expect(mockReconcile).toHaveBeenCalledWith(
      expect.objectContaining({ focusEntityIds: [issue.entity_id], source: "API" }),
    );
    expect(res.resolved).toBe(true);
    // Ledger: WIRED + RESOLVED_VERIFIED events.
    const events = mockLogEvent.mock.calls.map((c) => c[1] as string);
    expect(events).toContain("WIRED");
    expect(events).toContain("RESOLVED_VERIFIED");
  });

  it("stays OPEN when the detector still flags the entity", async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ code: "CSE" }] })
      .mockResolvedValueOnce({ rows: [{ ...issue, status: "OPEN" }] }); // still open
    mockTxQuery
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    const res = await wireIssue(issue, { kind: "department", code: "CSE" }, auth("admin"));
    expect(res.resolved).toBe(false);
    expect(res.stillOpen).toEqual(["I-10-missing-department-workplace"]);
  });
});

describe("forwardIssue", () => {
  it("rejects unknown roles and contextless forwards", async () => {
    await expect(forwardIssue(issue, { role: "warden", comment: "x" }, auth("admin"))).rejects.toThrow(
      "VALUE_NOT_FOUND",
    );
    await expect(
      forwardIssue(issue, { role: "sysadmin", comment: "short" }, auth("admin")),
    ).rejects.toThrow("VALIDATION");
  });

  it("reassigns owner + logs a FORWARDED event with context", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] }); // UPDATE
    const res = await forwardIssue(
      issue,
      { role: "sysadmin", comment: "needs topology access, escalating", scope: null },
      auth("hod"),
    );
    expect(res.ownerRole).toBe("sysadmin");
    const [issueId, eventType, , , details] = mockLogEvent.mock.calls[0];
    expect(eventType).toBe("FORWARDED");
    expect((details as Record<string, unknown>).comment).toBe("needs topology access, escalating");
  });
});
