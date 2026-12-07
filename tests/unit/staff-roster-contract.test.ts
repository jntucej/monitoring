import { describe, it, expect } from "vitest";
import type {
  StaffRosterRow,
  RosterOverflow,
  RosterCategoryGroup,
  DeadlineWatch,
  RoutingPolicy,
  GovernanceRule,
  DomainOutboxEvent,
  AuditEntry,
} from "@/lib/staff-roster-contract";

/**
 * Type-level + value-level contract locks for the staff-roster drill-down.
 * These prove the shapes the API / inspector / agent tooling all share,
 * and that the overflow aggregation the UI reads is well-formed.
 */

describe("staff-roster-contract: shapes", () => {
  it("a roster row carries the earth-layer facts", () => {
    const row: StaffRosterRow = {
      user_id: "u-1",
      name: "A. Clerk",
      email: "a@x.org",
      phone: null,
      role: "staff",
      status: "ACTIVE",
      designation: "Accounts Clerk",
      department_code: "CO",
      department_name: "Central Office",
      staff_category: "office_staff",
      leadership_category: "admin_desk",
      first_in: "2026-12-07T09:00:00Z",
      last_out: null,
      current_status: "IN",
      last_activity_at: "2026-12-07T09:00:00Z",
      open_approvals: 2,
      open_watches: 0,
      sla_breached: false,
    };
    expect(row.leadership_category).toBe("admin_desk");
    expect(row.current_status).toBe("IN");
  });

  it("overflow aggregates SLA + watch + circuit state", () => {
    const ov: RosterOverflow = {
      open_watches: 4,
      breached_watches: 1,
      sla_cells: [
        { stage: "principal", total: 3, withinSla: 2, breached: 1, rate: 66 },
        { stage: "hod", total: 5, withinSla: 5, breached: 0, rate: 100 },
      ],
      llm_circuit_open: true,
    };
    const totalBreached = ov.sla_cells.reduce((s, c) => s + c.breached, 0);
    expect(totalBreached).toBe(1);
    expect(ov.sla_cells.filter((c) => c.breached > 0)).toHaveLength(1);
    expect(ov.llm_circuit_open).toBe(true);
  });

  it("a category group exposes the SLA-overflow count", () => {
    const g: RosterCategoryGroup = {
      category: "academic_exam",
      label: "Academic & Examination",
      count: 14,
      active: 12,
      open_approvals: 3,
      open_watches: 0,
      sla_breached: 1,
      rows: [],
    };
    expect(g.sla_breached).toBe(1);
  });
});

describe("staff-roster-contract: kernel-table value objects", () => {
  it("DeadlineWatch uses the real watch_type / status enums", () => {
    const w: DeadlineWatch = {
      id: "w-1",
      watch_type: "SLA_ESCALATION",
      entity_type: "approval",
      entity_id: "e-1",
      due_at: "2026-12-07T00:00:00Z",
      status: "BREACHED",
      escalation_step: 1,
      policy_version_id: "p-1",
      resolved_at: null,
      resolved_by: null,
    };
    expect(w.watch_type).toBe("SLA_ESCALATION");
    expect(w.status).toBe("BREACHED");
  });

  it("RoutingPolicy carries escalation chain + SLA + rollback pointer", () => {
    const p: RoutingPolicy = {
      id: "rp-1",
      policy_key: "SLA_ESCALATION",
      version: 3,
      category: "general",
      stage_1_role: "hod",
      escalation_chain: ["hod", "vice_principal", "principal"],
      sla_timeout_hours: 24,
      allow_direct_bypass: false,
      reply_visibility: "dual_constraint_tagged",
      auto_promote_to_kb: false,
      scope_filter: { department: "CSE" },
      effective_from: "2026-01-01T00:00:00Z",
      effective_to: null,
      status: "ACTIVE",
      rollback_pointer: null,
      dry_run_summary: null,
    };
    expect(p.escalation_chain).toHaveLength(3);
    expect(p.status).toBe("ACTIVE");
  });

  it("GovernanceRule enforces the two-person quorum fields", () => {
    const g: GovernanceRule = {
      key: "TOPOLOGY_MUTATED",
      quorum_count: 2,
      quorum_roles: ["PRINCIPAL", "SYSADMIN"],
      allowed_channels: ["telegram", "in_app"],
      rollback_window_hours: 24,
      effective_from: "2026-01-01T00:00:00Z",
      version: 1,
      status: "ACTIVE",
    };
    expect(g.quorum_count).toBe(2);
    expect(g.quorum_roles).toContain("SYSADMIN");
  });

  it("DomainOutboxEvent + AuditEntry carry the ACID-commit + Noted fields", () => {
    const ev: DomainOutboxEvent = {
      id: "o-1",
      event_type: "STAFF_DELEGATE_ACTIVATED",
      payload: { staff_id: "s-1" },
      status: "SENT",
      attempts: 1,
      next_retry_at: "2026-12-07T00:00:00Z",
      last_error: null,
      created_at: "2026-12-07T00:00:00Z",
      processed_at: "2026-12-07T00:01:00Z",
    };
    const a: AuditEntry = {
      id: "a-1",
      actor_id: "u-principal",
      actor_role: "PRINCIPAL",
      action_key: "TOPOLOGY_UNLOCK_LIVE_TELEMETRY",
      is_noted_audit: true,
      reason: "Emergency GPS review — H0201 curfew breach",
      quorum_partner_ref: "u-sysadmin",
      payload_snapshot: { entity_id: "e-1" },
      created_at: "2026-12-07T00:00:00Z",
    };
    expect(ev.status).toBe("SENT");
    expect(a.is_noted_audit).toBe(true);
    expect(a.quorum_partner_ref).toBe("u-sysadmin");
  });
});
