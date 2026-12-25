import { describe, it, expect, vi, beforeEach } from "vitest";
import { fallbackTimetableGovernance } from "@/lib/kernel/timetable-governance";

const mockQuery = vi.fn();
const mockWithOutboxTransaction = vi.fn();
const mockBuildTimetableCatalog = vi.fn();

vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

vi.mock("@/lib/kernel/outbox", () => ({
  withOutboxTransaction: (...args: unknown[]) =>
    mockWithOutboxTransaction(...args),
}));

vi.mock("@/middleware/authorization", () => ({
  withAuthorization: (handler: unknown) => handler,
}));
// The route wraps POST in withMutationGuard (CSRF + rate-limit +
// trusted-headers); expose the raw handler for the direct-call test style.
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown) => handler,
}));

vi.mock("@/server/services/autonomous/timetable-studio", () => ({
  buildTimetableCatalog: (...args: unknown[]) =>
    mockBuildTimetableCatalog(...args),
}));

describe("request-change — closed-loop escalation bundle + atomic outbox", () => {
  beforeEach(() => {
    mockQuery.mockReset();
    mockWithOutboxTransaction.mockReset();
    mockBuildTimetableCatalog.mockReset();
    mockQuery.mockResolvedValue({ rows: [] });
    mockWithOutboxTransaction.mockImplementation(
      async (fn: (() => Promise<string>) | undefined) => {
        // First arg is the transaction callback per route usage.
        if (typeof fn === "function") return fn();
        throw new Error("unexpected withOutboxTransaction call shape");
      },
    );
    mockBuildTimetableCatalog.mockResolvedValue({
      template: {
        id: "tpl-1",
        policyVersionId: "policy-v3",
      },
      allocations: [
        {
          id: "alloc-1",
          sectionId: "sec-cs-1",
          courseCode: "CS201",
          shortForm: "DS",
          subjectName: "Data Structures",
          targetPeriods: 4,
          facultyIds: ["f1", "f2"],
        },
      ],
      entries: [
        {
          id: "entry-1",
          sectionId: "sec-cs-1",
          allocationId: "alloc-1",
          spanPeriods: 2,
        },
      ],
      governance: fallbackTimetableGovernance(),
      lintDiagnostics: [{ code: "workload_deficit", severity: "warning" }],
    });
  });

  it("forwards a faculty change request with full context bundle and commits outbox/deadline/audit", async () => {
    const { POST } =
      await import("@/app/api/admin/timetable/request-change/route");
    const req = {
      json: async () => ({
        reason: "Need a room swap for lab",
        action: "section_timetable",
      }),
    } as any;
    const auth = {
      role: "faculty",
      userId: "u-faculty",
      departmentId: "CSE",
    } as any;

    const res = await (POST as any)(req, { auth });
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.success).toBe(true);
    expect(json.data).toMatchObject({
      nextAuthority: "STEWARD",
      allowed: false,
      forwardedTo: ["timetable_coordinator", "admin"],
      contextBundle: {
        section_id: "sec-cs-1",
        template_id: "tpl-1",
        policy_version: "policy-v3",
        requested_by: "u-faculty",
        requested_role: "faculty",
        reason: "Need a room swap for lab",
        scope: "SECTION_TIMETABLE",
        next_authority: "STEWARD",
      },
    });
    expect(json.data.contextBundle.conflict_linter_report).toMatchObject({
      valid: true,
      diagnostics: [{ code: "workload_deficit", severity: "warning" }],
    });
    expect(json.data.contextBundle.workload_diff.totals).toMatchObject({
      target_periods: 4,
      scheduled_periods: 2,
      delta: -2,
    });

    expect(mockWithOutboxTransaction).toHaveBeenCalledTimes(1);
    const outboxArgs = mockWithOutboxTransaction.mock.calls[0];
    // The transaction callback is first; the outbox event + deadline + audit
    // are passed as structured metadata (order-insensitive assertion below).
    const serialized = JSON.stringify(outboxArgs.slice(1));
    expect(serialized).toContain("TimetableChangeRequested");
    expect(serialized).toContain("SLA_ESCALATION");
    expect(serialized).toContain("timetable.change_requested");
    expect(serialized).toContain("sec-cs-1");
    expect(serialized).toContain("tpl-1");
  });

  it("rejects a change request without a reason", async () => {
    const { POST } =
      await import("@/app/api/admin/timetable/request-change/route");
    const req = { json: async () => ({}) } as any;
    const res = await (POST as any)(req, {
      auth: { role: "faculty", userId: "u-faculty" },
    });
    expect(res.status).toBe(400);
    expect(mockWithOutboxTransaction).not.toHaveBeenCalled();
  });
});
