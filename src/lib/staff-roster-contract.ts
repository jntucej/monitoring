// src/lib/staff-roster-contract.ts
//
// The shared TypeScript contract for the leadership-tier staff-roster
// drill-down. Mirrors the REAL kernel schemas (database/migrations/
// 20270131000055/56 + 20271130000001) so the API, the inspection model, and
// any future agent-generated tooling all type against one source of truth.
//
// Design rule: the frontend is a pure renderer — every category label, SLA
// threshold, escalation chain, and circuit state is read from the API
// payload (sourced from the catalog + kernel tables), never hardcoded in JSX.

/** The 5 leadership staff-category groups. */
export type LeadershipCategory =
  | "academic_exam"
  | "admin_desk"
  | "technical_lab"
  | "hostel_estate_security_library"
  | "outsourced_contract"
  | "uncategorized";

/** A single candidate row in the roster (the "earth" execution layer). */
export interface StaffRosterRow {
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: string;
  status: "ACTIVE" | "LOCKED" | "SUSPENDED" | "DISABLED" | "DEPROVISIONED";
  designation: string | null;
  department_code: string | null;
  department_name: string | null;
  /** Free-form sub-type (e.g. "office_staff", "lab_assistant"). */
  staff_category: string | null;
  /** The 5-group taxonomy this row belongs to. */
  leadership_category: LeadershipCategory;
  /** Today's gate presence (Level-0 facts). */
  first_in: string | null;
  last_out: string | null;
  current_status: "IN" | "OUT" | "UNKNOWN";
  last_activity_at: string | null;
  /** Open approvals this candidate must act on (permissions ledger). */
  open_approvals: number;
  /** Open SLA/curfew watches keyed to this candidate's entities. */
  open_watches: number;
  /** Whether the active routing policy for this row's stage is breached. */
  sla_breached: boolean;
}

export interface RosterCategoryGroup {
  category: LeadershipCategory;
  label: string;
  count: number;
  active: number;
  open_approvals: number;
  open_watches: number;
  /** SLA-overflow indicator for this category (control-overflow rule 1). */
  sla_breached: number;
  rows: StaffRosterRow[];
}

export interface RosterOverflow {
  /** Total open watches across the campus (curfew / SLA / pass expiry). */
  open_watches: number;
  /** Watches past `due_at` still OPEN (auto-BREACHED per control-overflow rule 1). */
  breached_watches: number;
  /** Per-stage SLA breach counts (from /api/principal/sla-heatmap). */
  sla_cells: Array<{ stage: string; total: number; withinSla: number; breached: number; rate: number }>;
  /**
   * Deterministic Fast-Lookup Mode is ON when true (control-overflow rule 4):
   * read from `llm_circuit_state` — when AI degrades, lookups fall back to
   * verified-KB/SQL so record checks never stall.
   */
  llm_circuit_open: boolean;
}

export interface StaffRosterResponse {
  success: boolean;
  data: {
    date: string;
    total: number;
    active: number;
    open_approvals: number;
    open_watches: number;
    groups: RosterCategoryGroup[];
    overflow: RosterOverflow;
  };
}

/* ── Kernel-table value objects (for agent tooling / future writes) ────── */

/** A `domain_outbox` event — the single-ACID-commit outbox record. */
export interface DomainOutboxEvent {
  id: string;
  event_type: string;
  payload: Record<string, unknown>;
  status: "PENDING" | "PROCESSING" | "SENT" | "DEAD_LETTER";
  attempts: number;
  next_retry_at: string;
  last_error: string | null;
  created_at: string;
  processed_at: string | null;
}

/** A `processed_events` idempotency record (dedup, control-overflow rule 2). */
export interface ProcessedEvent {
  idempotency_key: string;
  source: string;
  event_type: string;
  entity_ref: string | null;
  processed_at: string;
}

/** A `deadline_watches` row (SLA escalation, control-overflow rule 1). */
export interface DeadlineWatch {
  id: string;
  watch_type:
    | "CURFEW_RETURN"
    | "SLA_ESCALATION"
    | "SEMESTER_TRANSITION"
    | "CIRCULAR_EXPIRY"
    | "PASS_EXPIRY";
  entity_type: string;
  entity_id: string;
  due_at: string;
  status: "OPEN" | "RESOLVED" | "BREACHED" | "CANCELLED";
  escalation_step: number;
  policy_version_id: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
}

/** A `routing_policies` row — the versioned escalation + SLA rule. */
export interface RoutingPolicy {
  id: string;
  policy_key: string;
  version: number;
  category: "academic" | "hostel" | "exam" | "grievance" | "general";
  stage_1_role: string;
  /** The escalation chain, walked when a watch breaches (delegates resolved). */
  escalation_chain: string[];
  sla_timeout_hours: number;
  allow_direct_bypass: boolean;
  reply_visibility: "private_dm" | "group_chat" | "dual_constraint_tagged";
  auto_promote_to_kb: boolean;
  scope_filter: Record<string, unknown>;
  effective_from: string;
  effective_to: string | null;
  status: "DRAFT" | "DRY_RUN_VERIFIED" | "ACTIVE" | "ARCHIVED";
  /** One-click rollback target (Level-3 co-sign action). */
  rollback_pointer: string | null;
  dry_run_summary: Record<string, unknown> | null;
}

/** A `governance_matrix` row — quorum + rollback rules for high-risk verbs. */
export interface GovernanceRule {
  key: string;
  quorum_count: number;
  quorum_roles: string[];
  allowed_channels: string[];
  rollback_window_hours: number | null;
  effective_from: string;
  version: number;
  status: "DRAFT" | "ACTIVE" | "SUSPENDED" | "ROLLBACK_PENDING";
}

/** An `audit_trail` entry — the immutable "Noted" record (Level-4 custodian). */
export interface AuditEntry {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action_key: string;
  /** True when the Principal manually unlocked live telemetry (mandatory reason). */
  is_noted_audit: boolean;
  reason: string | null;
  /** Second signatory for quorum actions (two-person rule). */
  quorum_partner_ref: string | null;
  payload_snapshot: Record<string, unknown>;
  created_at: string;
}

/** The `llm_circuit_state` per-provider breaker (control-overflow rule 4). */
export interface LlmCircuitState {
  provider_key: string;
  circuit_open: boolean;
  consecutive_failures: number;
  last_failure_at: string | null;
  last_success_at: string | null;
  half_open_probe_at: string | null;
}
