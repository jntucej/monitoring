import { describe, it, expect } from "vitest";
import {
  resolveNextAuthority,
  buildForwardContextBundle,
  forwardOutboxEvent,
  type Readers,
  type ActiveDelegation,
} from "@/lib/permission-forward-bundle";
import type { RoutingPolicy } from "@/lib/staff-roster-contract";

const policy: RoutingPolicy = {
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
  dry_run_summary: { affected: 12 },
};

function readers(over: Partial<Readers> = {}): Readers {
  const base: Readers = {
    policy: async () => policy,
    outboxRef: async () => "out-1",
    auditHistory: async () => [
      {
        id: "a-1",
        actor_id: "u-1",
        actor_role: "hod",
        action_key: "ESCALATE",
        is_noted_audit: false,
        reason: null,
        quorum_partner_ref: null,
        payload_snapshot: {},
        created_at: "2026-12-07T00:00:00Z",
      },
    ],
    linter: async () => ({ valid: true, errors: [], warnings: [] }),
    activeDelegations: async () => [],
  };
  return { ...base, ...over };
}

describe("rule-3: leave-delegate resolution (skip officers on leave)", () => {
  it("escalates to the next role when no delegate is active", () => {
    const r = resolveNextAuthority(
      "hod",
      ["hod", "vice_principal", "principal"],
      [],
    );
    expect(r.nextAuthority).toBe("vice_principal");
    expect(r.delegate).toBeNull();
  });

  it("skips an on-leave officer by resolving its delegatee", () => {
    const delegates: ActiveDelegation[] = [
      {
        delegator_role: "hod",
        delegatee_user_id: "u-deleg",
        delegatee_name: "Delegated HOD",
        expires_at: "2026-12-08T00:00:00Z",
      },
    ];
    const r = resolveNextAuthority("hod", ["hod", "vice_principal", "principal"], delegates);
    // The hod itself is on leave → its delegatee receives the item.
    expect(r.nextAuthority).toBe("Delegated HOD");
    expect(r.delegate?.from_role).toBe("hod");
    expect(r.delegate?.active).toBe(true);
  });

  it("skips an on-leave role mid-chain and lands on the next clear role", () => {
    const delegates: ActiveDelegation[] = [
      {
        delegator_role: "vice_principal",
        delegatee_user_id: "u-vp-del",
        delegatee_name: "VP Delegate",
        expires_at: "2026-12-08T00:00:00Z",
      },
    ];
    // Current role is hod (not on leave) → escalate to vice_principal,
    // which IS on leave → resolve its delegatee.
    const r = resolveNextAuthority("hod", ["hod", "vice_principal", "principal"], delegates);
    expect(r.nextAuthority).toBe("VP Delegate");
    expect(r.delegate?.from_role).toBe("vice_principal");
  });

  it("picks the earliest-expiring delegate when two cover the same role", () => {
    const delegates: ActiveDelegation[] = [
      { delegator_role: "hod", delegatee_user_id: "u-late", delegatee_name: "Late", expires_at: "2026-12-30T00:00:00Z" },
      { delegator_role: "hod", delegatee_user_id: "u-early", delegatee_name: "Early", expires_at: "2026-12-09T00:00:00Z" },
    ];
    const r = resolveNextAuthority("hod", ["hod", "vice_principal", "principal"], delegates);
    expect(r.nextAuthority).toBe("Early");
  });

  it("falls back to PRINCIPAL when the chain is exhausted", () => {
    const r = resolveNextAuthority("principal", ["hod", "vice_principal", "principal"], []);
    // principal is the last in the chain; nothing above it.
    expect(r.nextAuthority).toBe("PRINCIPAL");
  });
});

describe("rule-3: bundle assembly (no re-typing, full context)", () => {
  it("includes the policy, audit history, outbox ref, and delegate target", async () => {
    const bundle = await buildForwardContextBundle(
      {
        entity_id: "t-1",
        entity_type: "permission",
        staff_category: "academic_exam",
        current_role_key: "hod",
        policy_version: 3,
        policy_key: "SLA_ESCALATION",
        effective_from: "2026-01-01T00:00:00Z",
        effective_to: null,
        scope_filter: { department: "CSE" },
        dry_run_delta: { affected: 12 },
      },
      readers(),
    );
    expect(bundle.entity_id).toBe("t-1");
    expect(bundle.policy_version).toBe(3);
    expect(bundle.escalation_chain).toEqual(["hod", "vice_principal", "principal"]);
    expect(bundle.outbox_ref).toBe("out-1");
    expect(bundle.audit_history).toHaveLength(1);
    // No active delegates → escalate to the next chain role.
    expect(bundle.next_authority).toBe("vice_principal");
    expect(bundle.resolved_delegate).toBeNull();
    expect(bundle.linter_result.valid).toBe(true);
  });

  it("carries the active delegate into the bundle when one resolves", async () => {
    const bundle = await buildForwardContextBundle(
      {
        entity_id: "t-2",
        entity_type: "permission",
        staff_category: "hostel_estate_security_library",
        current_role_key: "hod",
        policy_version: 3,
        policy_key: "SLA_ESCALATION",
        effective_from: "2026-01-01T00:00:00Z",
        effective_to: null,
        scope_filter: {},
      },
      readers({
        activeDelegations: async () => [
          {
            delegator_role: "hod",
            delegatee_user_id: "u-d",
            delegatee_name: "HOD Delegate",
            expires_at: "2026-12-08T00:00:00Z",
          },
        ],
      }),
    );
    expect(bundle.next_authority).toBe("HOD Delegate");
    expect(bundle.resolved_delegate?.active).toBe(true);
    expect(bundle.resolved_delegate?.from_role).toBe("hod");
  });

  it("degrades to a valid (not throwing) bundle when kernel tables are missing", async () => {
    const broken: Readers = {
      policy: () => Promise.reject(new Error("no table")),
      outboxRef: () => Promise.reject(new Error("no table")),
      auditHistory: () => Promise.reject(new Error("no table")),
      linter: () => Promise.reject(new Error("no table")),
      activeDelegations: () => Promise.reject(new Error("no table")),
    };
    const bundle = await buildForwardContextBundle(
      {
        entity_id: "t-3",
        entity_type: "permission",
        staff_category: "admin_desk",
        current_role_key: "admin",
        policy_version: 1,
        policy_key: "escalation",
        effective_from: "2026-01-01T00:00:00Z",
        effective_to: null,
        scope_filter: {},
      },
      broken,
    );
    // Everything degrades to neutral defaults; the call still resolves.
    expect(bundle.outbox_ref).toBeNull();
    expect(bundle.audit_history).toEqual([]);
    expect(bundle.linter_result.valid).toBe(true);
    expect(bundle.escalation_chain).toEqual([]);
  });
});

describe("rule-3: outbox enqueue (single-ACID-commit reference)", () => {
  it("emits a PERMISSION_CONTEXT_FORWARD outbox event with the bundle target", async () => {
    const bundle = await buildForwardContextBundle(
      {
        entity_id: "t-4",
        entity_type: "permission",
        staff_category: "academic_exam",
        current_role_key: "hod",
        policy_version: 3,
        policy_key: "SLA_ESCALATION",
        effective_from: "2026-01-01T00:00:00Z",
        effective_to: null,
        scope_filter: { department: "CSE" },
      },
      readers(),
    );
    const ev = forwardOutboxEvent(bundle);
    expect(ev.event_type).toBe("PERMISSION_CONTEXT_FORWARD");
    expect(ev.status).toBe("PENDING");
    expect((ev.payload as Record<string, unknown>).to_authority).toBe("vice_principal");
    expect((ev.payload as Record<string, unknown>).from_role).toBe("hod");
    expect((ev.payload as Record<string, unknown>).entity_id).toBe("t-4");
  });
});
