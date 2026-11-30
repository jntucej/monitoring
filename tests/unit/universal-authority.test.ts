import { describe, it, expect, vi, beforeEach } from "vitest";
const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({ query: (...args: unknown[]) => mockQuery(...args) }));
import { resolveAuthority, isMetaRuleAction, UNIVERSAL_ROLES, COMMITTEE_VIEWS } from "@/lib/authority/universal";
function stub(matrix: unknown, chain: unknown) {
  mockQuery.mockReset();
  mockQuery.mockResolvedValueOnce({ rows: matrix ? [matrix] : [] }).mockResolvedValueOnce({ rows: chain ? [chain] : [] });
}
describe("Universal Authority Resolver", () => {
  beforeEach(() => { mockQuery.mockReset(); });
  it("direct when role in eligible_roles (single approver)", async () => {
    stub({ channel: "web_1click", required_approvers_count: 1, eligible_roles: ["hod","faculty"], require_dry_run: false, require_circular_attachment: false, scope_filter: {}, effective_from: "2026-01-01", effective_to: null, status: "ACTIVE", version: 3 }, null);
    const a = await resolveAuthority({ role: "hod", actionKey: "publish_circular", category: "academic" });
    expect(a.decision).toBe("direct");
  });
  it("forwards out-of-scope role (never dead-end)", async () => {
    stub({ channel: "web_single", required_approvers_count: 1, eligible_roles: ["principal","vice_principal"], require_dry_run: false, require_circular_attachment: true, scope_filter: {dept:"cs"}, effective_from: "2026-01-01", effective_to: null, status: "ACTIVE", version: 1 }, { head_role: "principal", delegate_user_id: null });
    const a = await resolveAuthority({ role: "student", actionKey: "publish_regulation", category: "academic" });
    expect(a.decision).toBe("forward");
    expect(a.forwardToRole).toBe("principal");
  });
  it("quorum when step_up_quorum", async () => {
    stub({ channel: "step_up_quorum", required_approvers_count: 2, eligible_roles: ["admin","principal"], require_dry_run: true, require_circular_attachment: false, scope_filter: {}, effective_from: "2026-01-01", effective_to: null, status: "ACTIVE", version: 2 }, null);
    const a = await resolveAuthority({ role: "admin", actionKey: "campus_lockdown", category: "general" });
    expect(a.decision).toBe("quorum");
  });
  it("meta-rule in-scope forces quorum", async () => {
    stub({ channel: "web_1click", required_approvers_count: 1, eligible_roles: ["principal","sysadmin"], require_dry_run: false, require_circular_attachment: false, scope_filter: {}, effective_from: "2026-01-01", effective_to: null, status: "ACTIVE", version: 1 }, null);
    expect(isMetaRuleAction("edit_governance_matrix")).toBe(true);
    const a = await resolveAuthority({ role: "principal", actionKey: "edit_governance_matrix", category: "general" });
    expect(a.decision).toBe("quorum");
  });
  it("resolves active leave delegate", async () => {
    stub({ channel: "web_single", required_approvers_count: 1, eligible_roles: ["principal"], require_dry_run: false, require_circular_attachment: false, scope_filter: {}, effective_from: "2026-01-01", effective_to: null, status: "ACTIVE", version: 1 }, { head_role: "principal", delegate_user_id: "delegate-uuid-123" });
    const a = await resolveAuthority({ role: "faculty", actionKey: "some_action", category: "general" });
    expect(a.decision).toBe("forward");
    expect(a.activeDelegate).toEqual({ role: "principal", userId: "delegate-uuid-123" });
  });
  it("unknown role + absent matrix → forward (never allow)", async () => {
    stub(null, null);
    const a = await resolveAuthority({ role: "some_unknown_role_xyz", actionKey: "anything", category: "general" });
    expect(a.decision).toBe("forward");
    expect(a.canDirect).toBe(false);
  });
  it("role + committee completeness", () => {
    expect(UNIVERSAL_ROLES).toContain("student");
    expect(UNIVERSAL_ROLES).toContain("chief_warden");
    expect(UNIVERSAL_ROLES).toContain("mess_incharge");
    expect(COMMITTEE_VIEWS).toContain("academic_senate");
    expect(COMMITTEE_VIEWS).toContain("iqac");
  });
});
