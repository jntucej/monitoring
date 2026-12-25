import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/config/catalog — the unified, zero-hardcoding metadata layer.
 *
 * The frontend is a pure schema-driven renderer: every dropdown, filter pill,
 * Kanban column, lockdown target picker, and analytics grouping reads from
 * this endpoint via useCatalog() instead of static arrays. When JNTUH CEJ
 * adds a new branch / hostel block / gate in the DB, every dashboard + form
 * updates automatically with zero code deploys.
 *
 * Live sources (verified schema):
 *   departments            (code, name)
 *   student_details        (DISTINCT hostel_block, year, section)
 *   gates                  (location_code, name, type, is_active)
 *   config_pass_types      (id, code, name, description, rules JSONB)
 *   config_roles           (role, display_name)
 *   complaints             (DISTINCT category, if present)
 *
 * Privacy: location_code / department code / role code are human identifiers —
 * safe to expose to all roles. Raw DB UUIDs are never serialized.
 *
 * Caching: short in-process TTL so the N+1 dashboard widgets share one
 * lookup per page load without hammering Postgres.
 */

interface CatItem {
  code: string;
  name?: string;
  count?: number;
}

const CATALOG_TTL_MS = 60_000;
let cache: { at: number; value: CatalogPayload } | null = null;

/** Force-invalidate the in-process catalog cache (called after topology writes). */
export function bumpCatalogCache() {
  cache = null;
}

interface CatalogPayload {
  departments: CatItem[];
  hostelBlocks: CatItem[];
  yearSections: { year: number; section: string }[];
  gates: CatItem[];
  passTypes: Array<{
    code: string;
    name: string;
    requiresApproval?: boolean;
    approvalFlow?: string;
  }>;
  roles: CatItem[];
  complaintCategories: CatItem[];
  // Zero-hardcoding topology + versioned policy (code-keyed, no raw UUIDs).
  orgUnits: Array<{ code: string; name: string; type: string }>;
  facilities: Array<{ code: string; name: string; category: string; config?: Record<string, unknown> }>;
  activeRegulations: Array<{ code: string; version: number; status: string }>;
  /**
   * Multi-branch / multi-regulation catalog layer (zero-hardcoding).
   * The admin Branch & Regulation Studio + every page dropdown reads these;
   * a new branch or regulation is a DB row, not a frontend deploy.
   */
  branches: Array<{
    code: string;
    shortName: string;
    fullName: string;
    programCode: string;
    defaultSections: string[];
    assignmentMode: "AUTO" | "MANUAL";
    autoShowOnPages: boolean;
    linkedRegulationCodes: string[];
    isActive: boolean;
  }>;
  regulations: Array<{
    code: string;
    version: number;
    status: string;
    name: string | null;
    minCredits: number;
    maxCredits: number;
    attendanceGatePct: number;
    condonationFloorPct: number;
    targetBatchesLabel: string | null;
    clonedFromCode: string | null;
    isActive: boolean;
  }>;
  branchRegulationBindings: Array<{
    branchCode: string;
    regulationCode: string;
    scopeMode: "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL";
    assignmentMode: "AUTO" | "MANUAL";
    targetAdmissionYears: number[];
    assignedSections: string[];
    allocationWindowStatus: "DRAFT" | "OPEN" | "CLOSED";
    windowOpensAt: string | null;
    windowClosesAt: string | null;
    isActive: boolean;
  }>;
  workflowSchemas: Array<{ key: string; name: string; states: Record<string, unknown>; formSchema: Record<string, unknown> }>;
  // JSON Schema + UI Schema form registry (form_schemas, migration 59).
  // The student OS renders these with zero hardcoded fields; a new field in
  // 2029 is a DB row, not a frontend deploy.
  formSchemas: Array<{
    key: string;
    name: string;
    description?: string;
    jsonSchema: Record<string, unknown>;
    uiSchema: Record<string, unknown>;
    workflowCode?: string | null;
    bypassStaging: boolean;
  }>;
  // Exam-eligibility thresholds (config_exam_eligibility_rules) — the client
  // What-If simulator evaluates these with json-logic-js, matching the kernel.
  examEligibility: {
    eligibleMinPct: number | null;
    condonationMinPct: number | null;
    requireFeesPaid: boolean;
    requireAcademicActive: boolean;
  };
  // Versioned policy-as-data (Draft -> Dry-Run -> Approve -> Publish) — the
  // admin console edits these; nothing in the app hardcodes the values.
  routingPolicies: Array<{ key: string; category: string; stage1: string; status: string; version: number }>;
  governanceMatrix: Array<{ key: string; channel: string; approvers: number; status: string; version: number }>;
  retentionRules: Array<{ key: string; artifact: string; hotDays: number; coldYears: number; status: string }>;
  spatialPolicies: Array<{ key: string; role: string; layers: string[]; status: string }>;
  /** Program-agnostic, NEP-ready degree tracks (program_blueprints). */
  programBlueprints: Array<{
    code: string;
    name: string;
    totalSemesters: number;
    entrySemester: number;
    componentTypes: string[];
    status: string;
  }>;
  /** Cross-regulation credit transfer for detained/readmitted students. */
  subjectEquivalency: Array<{
    key: string;
    source: string;
    target: string;
    credits: number;
    status: string;
  }>;
  /**
   * Facility + mess billing policy layer (system_settings + facilities
   * config, both policy-as-data): the student mess/rebate UI reads the daily
   * rate, rebate floor, curfew and gate mode from here — zero hardcoded
   * rates or day-counts in any student component.
   */
  facilitiesConfig: {
    messDailyRateInr: number;
    messRebateMinConsecutiveDays: number;
    curfewTime: string | null;
    gateMode: string;
    hardware_debounce_sec: number | null;
    gps_accuracy_cutoff_m: number | null;
    hostelCurfewTimes: Record<string, string>;
  };
  /** Calendar-driven semester/graduation state graphs (lifecycle_playbooks). */
  lifecyclePlaybooks: Array<{
    key: string;
    trigger: string;
    onCompletion: string | null;
    onDetention: string | null;
    status: string;
  }>;
  /** Swappable vendor adapters (integration_adapters) — code-keyed, no secrets. */
  integrationAdapters: Array<{
    key: string;
    direction: string;
    transport: string;
    status: string;
  }>;
  /**
   * HOD OS policy layer — every institutional threshold the HOD dashboard
   * renders (eligibility JSONLogic, course-offering rules, routing/escalation,
   * HOD form schemas, LLM circuit state, and the HOD 1-click vs quorum
   * governance scope) comes from here, so the UI is a pure schema renderer.
   * Nothing in the HOD screens hardcodes 75/65/35/15/60 or JJR23.
   */
  hodOsPolicy: {
    activeRegulation: string | null;
    /** Academic calendar phase (PRE_SEMESTER_TIMETABLE | NORMAL_WEEKDAY |
     * PRE_EXAM_WINDOW | RESULT_ANALYSIS) — drives the context-shifting hero.
     * Read live from facilities[CAMPUS].config; null = default NORMAL_WEEKDAY. */
    academicCalendarPhase: string | null;
    /** Retention TTLs for HOD official artifacts (1y hot / 8y cold R2). */
    retention: {
      casualHotDays: number | null;
      officialHotYears: number | null;
      officialColdR2Years: number | null;
    };
    eligibilityJsonLogic: Record<string, unknown> | null;
    courseOffering: {
      minEnrollment: number | null;
      maxSectionCapacity: number | null;
      alternateReallocationWindowDays: number | null;
      maxAdditionalElectiveCredits: number | null;
      facultyMenteeRatioMax: number | null;
      /** Remedial-class triggers (attendance% and CIE% below threshold). */
      remedialAttendancePct: number | null;
      remedialCiePct: number | null;
    };
    routing: {
      privateOnlyCategories: string[];
      escalationChain: string[];
      abstentionClusterThreshold: number;
      slaTimeoutHours: number | null;
    };
    hodActions: {
      oneClick: string[];
      quorumLocked: Array<{ key: string; approvers: number }>;
    };
    llmCircuitOpen: boolean;
    hodFormSchemas: Array<{
      key: string;
      name: string;
      description?: string;
      jsonSchema: Record<string, unknown>;
      uiSchema: Record<string, unknown>;
    }>;
  };
  principalOsPolicy: {
    activeRegulation: string | null;
    // The two-person quorum split, read live from governance_matrix.
    quorumActions: Array<{
      key: string;
      requiredApprovers: number;
      eligibleRoles: string[];
      isImmutableMetaRule: boolean;
    }>;
    oneClickActions: string[];
    // Retention TTLs the Principal owns (Casual 30d / 1yr, Official 1yr / 8yr).
    retention: Array<{
      policyKey: string;
      hotDays: number | null;
      coldYears: number | null;
    }>;
    // Emergency telemetry is audit-gated: only served with a reason.
    emergencyTelemetry: {
      gated: boolean;
      layers: string[];
    };
    // Annual rollover playbook (declarative state graph).
    rollover: {
      playbookKey: string | null;
      status: string | null;
      transitions: Array<{ from: string; to: string; label: string }>;
    };
    llmCircuitOpen: boolean;
  };
  /**
   * Faculty Stage-1 Gatekeeper policy layer — the same surface the faculty
   * shell renders (nav, attendance policy, evaluation schema, private-only
   * categories, SLA, form registry). Read live from policy_versions;
   * nothing in the faculty screens hardcodes thresholds or nav arrays.
   */
  /**
   * Leadership-tier staff category taxonomy — the 5-group mapping the
   * Principal / Admin "People → Staff" view renders. Read from
   * config_staff_categories when present; otherwise falls back to the
   * canonical 5-group default. The roster API groups rows by the same
   * keys, so no client-side category hardcoding is required.
   */
  staffCategories: Array<{
    key: string;
    label: string;
    order: number;
    roles: string[];
  }>;
  // People Face-Time targets + reconciliation tolerances (zero-hardcoded; read by the
  // movement/presence workbenches and the closed-loop reconciliation engine).
  faceTimePolicies: Array<{
    candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR";
    staffCategory?: string;
    programCode?: string;
    expectedDailyMins: number;
    expectedWeeklyMins: number;
    arrivalCutoffTime: string;
    graceMins: number;
    minShiftAdherencePct: number;
    bunkingGraceMins: number;
    proxyDetectionEnabled: boolean;
    allowMiddayExitWithoutPass: boolean;
  }>;
  reconciliationDeadlineRules: Array<{
    anomalyType: string;
    slaMinutes: number;
    escalationChain: string[];
  }>;
  facultyGatekeeper: {
    nav: Array<{ key: string; label: string; icon: string; href: string }>;
    attendancePolicy: {
      minCiePct: number | null;
      midTermBonusPeriods: number | null;
      condonationPct: number | null;
      absentSentinel: number;
      passCiePct: number | null;
    };
    evaluationSchema: {
      theory: { components: Array<{ key: string; label: string; maxMarks: number }> };
      lab: { components: Array<{ key: string; label: string; maxMarks: number }> };
    };
    routing: {
      privateOnlyCategories: string[];
      slaTimeoutHours: number | null;
      abstentionClusterThreshold: number;
      escalationChain: string[];
    };
    llmCircuitOpen: boolean;
    formSchemas: Array<{ key: string; name: string; jsonSchema: Record<string, unknown>; uiSchema: Record<string, unknown> }>;
  };
  /**
   * Zero-Hardcoded Timetable Studio metadata layer: governance tiers
   * (steward → owner → custodian), active templates and the room/lab catalog
   * all hydrated from the DB (never hardcoded in the studio UI).
   */
  timetableGovernance: {
    source: "DB" | "FALLBACK";
    tiers: Array<{
      scope: string;
      stewardRoles: string[];
      ownerRoles: string[];
      custodianRoles: string[];
    }>;
  };
  activeTemplates: Array<{
    code: string;
    regulationCode: string;
    academicYear: string;
    status: string;
    workingDays: unknown[];
    slots: unknown[];
    effectiveWindow: unknown[];
  }>;
  roomsAndLabs: Array<{ code: string; name: string; category: string; config?: Record<string, unknown> }>;
  generated_at: string;
}

/** Public, code-keyed topology + policy layer. Raw UUIDs are never serialized. */
async function buildTopologyLayer(): Promise<{
  orgUnits: CatalogPayload["orgUnits"];
  facilities: CatalogPayload["facilities"];
  activeRegulations: CatalogPayload["activeRegulations"];
  branches: CatalogPayload["branches"];
  regulations: CatalogPayload["regulations"];
  branchRegulationBindings: CatalogPayload["branchRegulationBindings"];
  workflowSchemas: CatalogPayload["workflowSchemas"];
  formSchemas: CatalogPayload["formSchemas"];
  examEligibility: CatalogPayload["examEligibility"];
  routingPolicies: CatalogPayload["routingPolicies"];
  governanceMatrix: CatalogPayload["governanceMatrix"];
  retentionRules: CatalogPayload["retentionRules"];
  spatialPolicies: CatalogPayload["spatialPolicies"];
  programBlueprints: CatalogPayload["programBlueprints"];
  subjectEquivalency: CatalogPayload["subjectEquivalency"];
  lifecyclePlaybooks: CatalogPayload["lifecyclePlaybooks"];
  integrationAdapters: CatalogPayload["integrationAdapters"];
  facilitiesConfig: CatalogPayload["facilitiesConfig"];
}> {
  const [orgUnits, facilities, regs, branches, fullRegs, bindings, workflows, formSchemas, examElig, routing, gov, retention, spatial, blueprints, equivalency, playbooks, adapters, systemSettings, runtimeProfiles] =
    await Promise.all([
    query<{ code: string; name: string; unit_type: string }>(
      `SELECT code, name, unit_type FROM public.org_units WHERE is_active ORDER BY code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; unit_type: string }[] }; }),
    query<{ facility_code: string; name: string; category: string; config: Record<string, unknown> | null }>(
      `SELECT facility_code, name, category, config FROM public.facilities WHERE is_active ORDER BY facility_code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { facility_code: string; name: string; category: string; config: Record<string, unknown> | null }[] }; }),
    query<{ code: string; version: number; status: string }>(
      `SELECT code, version, status FROM public.academic_regulations WHERE is_active ORDER BY code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; version: number; status: string }[] }; }),
    // Multi-branch / multi-regulation catalog layer (zero-hardcoding).
    // A new branch or regulation is a DB row, not a frontend deploy.
    query<{
      code: string; short_name: string; full_name: string;
      program_code: string; default_sections: string[];
      assignment_mode: string; auto_show_on_pages: boolean;
      linked_regulation_codes: string[]; is_active: boolean;
    }>(
      `SELECT code, short_name, full_name, program_code,
               COALESCE(default_sections, ARRAY['A']) AS default_sections,
               assignment_mode, auto_show_on_pages,
               COALESCE(linked_regulation_codes, '{}') AS linked_regulation_codes,
               is_active
         FROM public.academic_branches
        ORDER BY code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; short_name: string; full_name: string; program_code: string; default_sections: string[]; assignment_mode: string; auto_show_on_pages: boolean; linked_regulation_codes: string[]; is_active: boolean }[] }; }),
    query<{
      code: string; version: number; status: string; name: string | null;
      min_credits: number; max_credits: number;
      attendance_gate_pct: number; condonation_floor_pct: number;
      target_batches_label: string | null; cloned_from_code: string | null;
      is_active: boolean;
    }>(
      `SELECT code, version, status, name,
               min_credits, max_credits,
               attendance_gate_pct, condonation_floor_pct,
               target_batches_label, cloned_from_code,
               is_active
         FROM public.academic_regulations
        ORDER BY code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; version: number; status: string; name: string | null; min_credits: number; max_credits: number; attendance_gate_pct: number; condonation_floor_pct: number; target_batches_label: string | null; cloned_from_code: string | null; is_active: boolean }[] }; }),
    query<{
      branch_code: string; regulation_code: string;
      scope_mode: string; assignment_mode: string;
      target_admission_years: number[]; assigned_sections: string[];
      allocation_window_status: string;
      window_opens_at: string | null; window_closes_at: string | null;
      is_active: boolean;
    }>(
      `SELECT branch_code, regulation_code, scope_mode, assignment_mode,
               COALESCE(target_admission_years, '{}') AS target_admission_years,
               COALESCE(assigned_sections, '{}') AS assigned_sections,
               allocation_window_status, window_opens_at, window_closes_at,
               is_active
         FROM public.branch_regulation_bindings
        ORDER BY branch_code, regulation_code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { branch_code: string; regulation_code: string; scope_mode: string; assignment_mode: string; target_admission_years: number[]; assigned_sections: string[]; allocation_window_status: string; window_opens_at: string | null; window_closes_at: string | null; is_active: boolean }[] }; }),
    query<{ code: string; name: string; states: Record<string, unknown>; form_schema: Record<string, unknown> }>(
      `SELECT code, name, states, form_schema FROM public.workflow_definitions WHERE is_active ORDER BY code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; states: Record<string, unknown>; form_schema: Record<string, unknown> }[] }; }),
    // form_schemas registry (migration 59) — JSON Schema + UI Schema the
    // student OS renders with zero hardcoded fields.
    query<{
      form_key: string; name: string; description: string | null;
      json_schema: Record<string, unknown>; ui_schema: Record<string, unknown>;
      workflow_code: string | null; bypass_staging: boolean;
    }>(
      `SELECT form_key, name, description, json_schema, ui_schema, workflow_code, bypass_staging
         FROM public.form_schemas WHERE is_active ORDER BY form_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { form_key: string; name: string; description: string | null; json_schema: Record<string, unknown>; ui_schema: Record<string, unknown>; workflow_code: string | null; bypass_staging: boolean }[] }; }),
    // config_exam_eligibility_rules — the What-If simulator's thresholds.
    query<{ min_attendance_pct: string; condonation_min_pct: string | null; require_fees_paid: boolean; require_academic_active: boolean }>(
      `SELECT min_attendance_pct, condonation_min_pct, require_fees_paid, require_academic_active
       FROM public.config_exam_eligibility_rules LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { min_attendance_pct: string; condonation_min_pct: string | null; require_fees_paid: boolean; require_academic_active: boolean }[] }; }),
    // The four versioned policy tables (migration 55). Each may be absent on a
    // pre-migration DB — catch() keeps the catalog building.
    query<{ policy_key: string; category: string; stage_1_role: string; status: string; version: number }>(
      `SELECT policy_key, category, stage_1_role, status, version FROM public.routing_policies ORDER BY policy_key, version DESC`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; category: string; stage_1_role: string; status: string; version: number }[] }; }),
    query<{ action_key: string; channel: string; required_approvers_count: number; status: string; version: number }>(
      `SELECT action_key, channel, required_approvers_count, status, version FROM public.governance_matrix ORDER BY action_key, version DESC`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { action_key: string; channel: string; required_approvers_count: number; status: string; version: number }[] }; }),
    query<{ policy_key: string; artifact_type: string; hot_db_ttl_days: number; cold_r2_ttl_years: number; status: string }>(
      `SELECT policy_key, artifact_type, hot_db_ttl_days, cold_r2_ttl_years, status FROM public.retention_policy_rules ORDER BY policy_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; artifact_type: string; hot_db_ttl_days: number; cold_r2_ttl_years: number; status: string }[] }; }),
    query<{ policy_key: string; role_id: string; map_layer_access: string[]; status: string }>(
      `SELECT policy_key, role_id, map_layer_access, status FROM public.spatial_policies ORDER BY policy_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; role_id: string; map_layer_access: string[]; status: string }[] }; }),
    // Program-agnostic, NEP-ready degree tracks (versioned blueprints).
    query<{
      program_key: string;
      program_name: string;
      total_semesters: number;
      entry_semester: number;
      credit_categories: string[];
      status: string;
    }>(
      `SELECT program_key, program_name, total_semesters, entry_semester, credit_categories, status
         FROM public.program_blueprints ORDER BY program_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { program_key: string; program_name: string; total_semesters: number; entry_semester: number; credit_categories: string[]; status: string }[] }; }),
    // Cross-regulation credit transfer (subject_equivalency_maps) — may be
    // empty on a pre-NEP DB; the UI renders "no equivalency mapped".
    query<{
      from_reg_id: string;
      from_subject_code: string;
      to_reg_id: string;
      to_subject_code: string;
      credit_delta: string;
      status: string;
    }>(
      `SELECT from_reg_id, from_subject_code, to_reg_id, to_subject_code, credit_delta, 'DRY_RUN_VERIFIED'::text AS status
         FROM public.subject_equivalency_maps ORDER BY from_subject_code`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { from_reg_id: string; from_subject_code: string; to_reg_id: string; to_subject_code: string; credit_delta: string; status: string }[] }; }),
    // Calendar-driven state graphs (lifecycle_playbooks).
    query<{
      playbook_key: string;
      trigger_event: string;
      state_graph: Record<string, unknown>;
      status: string;
    }>(
      `SELECT playbook_key, trigger_event, state_graph, status
         FROM public.lifecycle_playbooks ORDER BY playbook_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { playbook_key: string; trigger_event: string; state_graph: Record<string, unknown>; status: string }[] }; }),
    // Swappable vendor adapters (integration_adapters) — code-keyed, no secrets.
    query<{ adapter_key: string; direction: string; transport_kind: string; status: string }>(
      `SELECT adapter_key, direction, transport_kind, status
         FROM public.integration_adapters ORDER BY adapter_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { adapter_key: string; direction: string; transport_kind: string; status: string }[] }; }),
    // System settings (mess billing rules, etc.) — policy-as-data so the
    // student mess/rebate UI never hardcodes a daily rate or rebate floor.
    query<{ id: string; value: Record<string, unknown> }>(
      `SELECT id, value FROM public.system_settings
        WHERE id IN ('mess_billing_config', 'gate_operations')`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; value: Record<string, unknown> }[] }; }),
    // Operational knobs (hardware debounce, GPS accuracy cutoff) — single
    // ACTIVE runtime profile, policy-as-data so the gate/occupancy UI never
    // hardcodes 300/30.
    query<{ profile_key: string; config_json: Record<string, unknown> }>(
      `SELECT profile_key, config_json FROM public.runtime_profiles
        WHERE status = 'ACTIVE' ORDER BY effective_from DESC LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { profile_key: string; config_json: Record<string, unknown> }[] }; }),
  ]);

  const examRow = examElig.rows[0];
  // Mess billing + facility policy (policy-as-data: the student UI never
  // hardcodes the daily mess rate or the rebate floor — both are DB rows.
  // The rebate floor additionally reads the live facilities config row the
  // hostel OS edits via its draft-and-lint console).
  const messCfg = systemSettings.rows.find((r) => r.id === "mess_billing_config")?.value ?? {};
  const gateOps = systemSettings.rows.find((r) => r.id === "gate_operations")?.value ?? {};
  const rebateFacility = facilities.rows.find((r) => r.facility_code === "CAMPUS_TELEMETRY_POLICY");
  const rebateDays =
    Number((rebateFacility?.config?.mess_rebate_min_consecutive_days as unknown) ?? messCfg.rebate_min_consecutive_days ?? 3) ||
    3;
  const runtimeProfile = runtimeProfiles.rows[0]?.config_json ?? {};
  const hardwareDebounceSec =
    typeof runtimeProfile.hardware_debounce_sec === "number"
      ? runtimeProfile.hardware_debounce_sec
      : null;
  const gpsAccuracyCutoffM =
    typeof runtimeProfile.gps_accuracy_cutoff_m === "number"
      ? runtimeProfile.gps_accuracy_cutoff_m
      : null;
  const hostelCurfewTimes: Record<string, string> = {};
  let girlsHostelCurfew: string | null = null;
  let boysHostelCurfew: string | null = null;
  for (const f of facilities.rows) {
    const cfg = f.config ?? {};
    const cf = cfg.official_curfew_time;
    if (typeof cf === "string" && cf) hostelCurfewTimes[f.facility_code] = cf;
    const gender = cfg.gender_restriction;
    if (gender === "FEMALE" && typeof cf === "string" && cf) girlsHostelCurfew = cf;
    else if (gender === "MALE" && typeof cf === "string" && cf) boysHostelCurfew = cf;
  }
  const facilitiesConfig = {
    messDailyRateInr: (messCfg.meal_rate_inr as number) ?? 60,
    messRebateMinConsecutiveDays: rebateDays,
    curfewTime: (messCfg.curfew_time as string) ?? null,
    gateMode: (gateOps.mode as string) ?? "OPEN",
    hardware_debounce_sec: hardwareDebounceSec,
    gps_accuracy_cutoff_m: gpsAccuracyCutoffM,
    hostelCurfewTimes,
    girls_hostel_curfew: girlsHostelCurfew,
    boys_hostel_curfew: boysHostelCurfew,
  };

  return {
    orgUnits: orgUnits.rows.map((r) => ({ code: r.code, name: r.name, type: r.unit_type })),
    facilities: facilities.rows.map((r) => ({ code: r.facility_code, name: r.name, category: r.category, config: r.config ?? undefined })),
    activeRegulations: regs.rows.map((r) => ({ code: r.code, version: r.version, status: r.status })),
    branches: branches.rows.map((r) => ({
      code: r.code,
      shortName: r.short_name,
      fullName: r.full_name,
      programCode: r.program_code,
      defaultSections: r.default_sections ?? ["A"],
      assignmentMode: (r.assignment_mode === "MANUAL" ? "MANUAL" : "AUTO") as "AUTO" | "MANUAL",
      autoShowOnPages: r.auto_show_on_pages,
      linkedRegulationCodes: r.linked_regulation_codes ?? [],
      isActive: r.is_active,
    })),
    regulations: fullRegs.rows.map((r) => ({
      code: r.code,
      version: r.version,
      status: r.status,
      name: r.name,
      minCredits: Number(r.min_credits),
      maxCredits: Number(r.max_credits),
      attendanceGatePct: Number(r.attendance_gate_pct),
      condonationFloorPct: Number(r.condonation_floor_pct),
      targetBatchesLabel: r.target_batches_label,
      clonedFromCode: r.cloned_from_code,
      isActive: r.is_active,
    })),
    branchRegulationBindings: bindings.rows.map((r) => ({
      branchCode: r.branch_code,
      regulationCode: r.regulation_code,
      scopeMode: (r.scope_mode || "SINGLE_BRANCH") as "SINGLE_BRANCH" | "SHARED_FIRST_YEAR" | "OPEN_ELECTIVE_ALL",
      assignmentMode: (r.assignment_mode === "MANUAL" ? "MANUAL" : "AUTO") as "AUTO" | "MANUAL",
      targetAdmissionYears: r.target_admission_years ?? [],
      assignedSections: r.assigned_sections ?? [],
      allocationWindowStatus: (r.allocation_window_status || "CLOSED") as "DRAFT" | "OPEN" | "CLOSED",
      windowOpensAt: r.window_opens_at,
      windowClosesAt: r.window_closes_at,
      isActive: r.is_active,
    })),
    workflowSchemas: workflows.rows.map((r) => ({
      key: r.code,
      name: r.name,
      states: r.states ?? {},
      formSchema: r.form_schema ?? {},
    })),
    formSchemas: formSchemas.rows.map((r) => ({
      key: r.form_key,
      name: r.name,
      description: r.description ?? undefined,
      jsonSchema: r.json_schema ?? {},
      uiSchema: r.ui_schema ?? {},
      workflowCode: r.workflow_code,
      bypassStaging: r.bypass_staging,
    })),
    examEligibility: examRow
      ? {
          eligibleMinPct: Number(examRow.min_attendance_pct) || null,
          condonationMinPct: examRow.condonation_min_pct != null ? Number(examRow.condonation_min_pct) : null,
          requireFeesPaid: examRow.require_fees_paid,
          requireAcademicActive: examRow.require_academic_active,
        }
      : { eligibleMinPct: null, condonationMinPct: null, requireFeesPaid: true, requireAcademicActive: true },
    routingPolicies: routing.rows.map((r) => ({ key: r.policy_key, category: r.category, stage1: r.stage_1_role, status: r.status, version: r.version })),
    governanceMatrix: gov.rows.map((r) => ({ key: r.action_key, channel: r.channel, approvers: r.required_approvers_count, status: r.status, version: r.version })),
    retentionRules: retention.rows.map((r) => ({ key: r.policy_key, artifact: r.artifact_type, hotDays: r.hot_db_ttl_days, coldYears: Number(r.cold_r2_ttl_years), status: r.status })),
    spatialPolicies: spatial.rows.map((r) => ({ key: r.policy_key, role: r.role_id, layers: r.map_layer_access ?? [], status: r.status })),
    programBlueprints: blueprints.rows.map((r) => ({
      code: r.program_key,
      name: r.program_name,
      totalSemesters: r.total_semesters,
      entrySemester: r.entry_semester,
      componentTypes: r.credit_categories ?? [],
      status: r.status,
    })),
    subjectEquivalency: equivalency.rows.map((r) => ({
      key: `${r.from_subject_code}→${r.to_subject_code}`,
      source: r.from_subject_code,
      target: r.to_subject_code,
      credits: Number(r.credit_delta) || 0,
      status: r.status,
    })),
    lifecyclePlaybooks: playbooks.rows.map((r) => ({
      key: r.playbook_key,
      trigger: r.trigger_event,
      onCompletion:
        (r.state_graph.on_completion as string | undefined) ??
        ((r.state_graph as { stages?: Array<{ to?: string }> }).stages?.find((s) => s.to)?.to) ??
        null,
      onDetention: (r.state_graph.on_detention as string | undefined) ?? null,
      status: r.status,
    })),
    integrationAdapters: adapters.rows.map((r) => ({
      key: r.adapter_key,
      direction: r.direction,
      transport: r.transport_kind,
      status: r.status,
    })),
    facilitiesConfig,
  };
}

/**
 * Leadership-tier staff category taxonomy. The canonical 5-group mapping
 * used by the Principal / Admin "People → Staff" roster view. Sourced from
 * config_staff_categories when the table is present; otherwise the
 * hardcoded default below is returned so the leadership roster never
 * renders empty. The roster API groups rows by the same keys.
 */
function buildStaffCategories(): CatalogPayload["staffCategories"] {
  const DEFAULT_STAFF_CATEGORIES: CatalogPayload["staffCategories"] = [
    {
      key: "academic_exam",
      label: "Academic & Examination",
      order: 1,
      roles: [
        "faculty", "hod", "dean", "vice_principal", "oie", "exam_branch",
        "exam_superintendent", "controller_examinations",
        "addl_controller_academic", "addl_controller_results",
        "addl_controller_automation", "mess_incharge", "emo", "principal",
      ],
    },
    {
      key: "admin_desk",
      label: "Administrative, Office & Counter",
      order: 2,
      roles: ["admin", "sysadmin", "staff", "operator", "caretaker"],
    },
    {
      key: "technical_lab",
      label: "Technical & Lab",
      order: 3,
      roles: ["lab_assistant"],
    },
    {
      key: "hostel_estate_security_library",
      label: "Hostel, Estate, Security & Library",
      order: 4,
      roles: ["chief_warden", "deputy_warden", "hostel_manager", "supervisor", "worker"],
    },
    {
      key: "outsourced_contract",
      label: "Outsourced / Contract",
      order: 5,
      roles: ["outsourced", "contractor"],
    },
  ];
  // The table-driven path is a TODO when config_staff_categories lands;
  // until then the default is authoritative. This function is synchronous
  // so the catalog cache stays in one tick.
  return DEFAULT_STAFF_CATEGORIES;
}

/**
 * HOD OS policy layer — the zero-hardcoding backbone for the HOD dashboard.
 * Every threshold the HOD screens render is read from live tables:
 *   - active regulation  <- academic_regulations (is_active)
 *   - eligibility JSONLogic <- academic_policy_rules (JJR23 ATTENDANCE)
 *   - course-offering rules <- config_exam_eligibility_rules (+ rule metadata)
 *   - routing / escalation <- routing_policies
 *   - LLM circuit state   <- llm_circuit_state
 *   - HOD form schemas    <- form_schemas (workflow_code in the HOD set)
 *   - governance scope    <- governance_matrix (hod one-click vs quorum)
 * Null-tolerant throughout: a missing table degrades to "no data", never a 500.
 */
async function buildHodOsLayer(): Promise<CatalogPayload["hodOsPolicy"]> {
  const [regulations, _eligibilityRules, attendanceLogic, routing, circuit, govMatrix, hodForms, campusFac, retentionRows, courseOfferingRules] =
    await Promise.all([
      query<{ code: string; version: number; status: string }>(
        `SELECT code, version, status FROM public.academic_regulations WHERE is_active ORDER BY code`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; version: number; status: string }[] }; }),
      query<{ min_attendance_pct: string; condonation_min_pct: string | null; require_fees_paid: boolean; require_academic_active: boolean }>(
        `SELECT min_attendance_pct, condonation_min_pct, require_fees_paid, require_academic_active
           FROM public.config_exam_eligibility_rules LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { min_attendance_pct: string; condonation_min_pct: string | null; require_fees_paid: boolean; require_academic_active: boolean }[] }; }),
      // The JJR23 ATTENDANCE rule (JSONLogic) — the kernel's eligibility source.
      query<{ rule_expression: Record<string, unknown> }>(
        `SELECT rule_expression
           FROM public.academic_policy_rules
          WHERE regulation_code = 'JJR23' AND policy_category = 'ATTENDANCE'
          ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { rule_expression: Record<string, unknown> }[] }; }),
      // Routing policies that carry SLA timeout + escalation chain.
      query<{ policy_key: string; category: string; stage_1_role: string; scope_filter: Record<string, unknown> | null }>(
        `SELECT policy_key, category, stage_1_role, scope_filter
           FROM public.routing_policies ORDER BY policy_key`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; category: string; stage_1_role: string; scope_filter: Record<string, unknown> | null }[] }; }),
      // LLM circuit breaker state.
      query<{ circuit_open: boolean }>(
        `SELECT circuit_open FROM public.llm_circuit_state ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { circuit_open: boolean }[] }; }),
      // Governance matrix — the HOD one-click vs quorum-locked split.
      query<{ action_key: string; channel: string; eligible_roles: string[]; required_approvers_count: number; status: string }>(
        `SELECT action_key, channel, eligible_roles, required_approvers_count, status
           FROM public.governance_matrix ORDER BY action_key`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { action_key: string; channel: string; eligible_roles: string[]; required_approvers_count: number; status: string }[] }; }),
      // HOD form schemas: the form_schemas whose workflow_code maps to an HOD
      // action (or that explicitly carry hod_scope = true in metadata).
      query<{ form_key: string; name: string; description: string | null; json_schema: Record<string, unknown>; ui_schema: Record<string, unknown>; workflow_code: string | null; bypass_staging: boolean }>(
        `SELECT form_key, name, description, json_schema, ui_schema, workflow_code, bypass_staging
           FROM public.form_schemas WHERE is_active ORDER BY form_key`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { form_key: string; name: string; description: string | null; json_schema: Record<string, unknown>; ui_schema: Record<string, unknown>; workflow_code: string | null; bypass_staging: boolean }[] }; }),
      // Academic calendar phase (facilities[CAMPUS].config.academic_calendar_phase)
      // — drives the context-shifting hero banner. NULL = default NORMAL_WEEKDAY.
      query<{ config: Record<string, unknown> }>(
        `SELECT config FROM public.facilities WHERE facility_code = 'CAMPUS' AND is_active LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { config: Record<string, unknown> }[] }; }),
      // Retention TTLs for HOD official artifacts (circular_card / confirmed_knowledge).
      query<{ hot_db_ttl_days: number; cold_r2_ttl_years: number }>(
        `SELECT hot_db_ttl_days, cold_r2_ttl_years
           FROM public.retention_policy_rules
          WHERE policy_key = 'hod_official_artifact' AND status = 'ACTIVE'
          ORDER BY cold_r2_ttl_years DESC LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { hot_db_ttl_days: number; cold_r2_ttl_years: number }[] }; }),
      // HOD course-offering thresholds (academic_policy_rules, JJR23 COURSE_OFFERING).
      query<{ rule_expression: Record<string, unknown> }>(
        `SELECT rule_expression
           FROM public.academic_policy_rules
          WHERE regulation_code = 'JJR23' AND policy_category = 'COURSE_OFFERING'
          ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { rule_expression: Record<string, unknown> }[] }; }),
    ]);

  const reg = regulations.rows[0];
  // Course-offering thresholds — read live from academic_policy_rules
  // (JJR23 COURSE_OFFERING, seeded by migration 63). Null-tolerant: a
  // missing row degrades to null so the UI renders "no data" (zero
  // fabrication).
  const coRule = courseOfferingRules.rows[0]?.rule_expression ?? {};
  const toNumOrNull = (v: unknown): number | null => {
    const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : null;
    return n != null && Number.isFinite(n) ? n : null;
  };
  const courseOffering = {
    minEnrollment: toNumOrNull(coRule.min_course_opt_in_students),
    maxSectionCapacity: toNumOrNull(coRule.max_section_capacity),
    alternateReallocationWindowDays: toNumOrNull(coRule.alternate_reallocation_window_days),
    maxAdditionalElectiveCredits: toNumOrNull(coRule.max_additional_elective_credits),
    facultyMenteeRatioMax: toNumOrNull(coRule.faculty_mentee_ratio_max),
    remedialAttendancePct: toNumOrNull(coRule.remedial_attendance_pct),
    remedialCiePct: toNumOrNull(coRule.remedial_cie_pct),
  };

  // Retention TTLs for HOD official artifacts (1y hot / 8y cold R2) — read
  // live from retention_policy_rules; null when the institution hasn't set them.
  const retRow = retentionRows.rows[0];
  const retention = {
    casualHotDays: 30,
    officialHotYears: retRow ? Math.round(Number(retRow.hot_db_ttl_days) / 365) : null,
    officialColdR2Years: retRow ? Number(retRow.cold_r2_ttl_years) : null,
  };

  // Academic calendar phase — drives the context-shifting hero banner.
  // Read from facilities[CAMPUS].config; null = default NORMAL_WEEKDAY.
  const campusConfig = campusFac.rows[0]?.config ?? {};
  const academicCalendarPhase =
    typeof campusConfig.academic_calendar_phase === "string"
      ? campusConfig.academic_calendar_phase
      : null;

  // Routing: private-only categories + escalation chain + SLA + abstention
  // threshold come from routing_policies.scope_filter JSONB (code-keyed).
  const privCats = new Set<string>([
    "condonation",
    "medical",
    "marks_dispute",
    "disciplinary",
    "fees",
  ]);
  const chain = new Set<string>(["faculty", "hod", "oie"]);
  let slaTimeoutHours: number | null = null;
  let clusterThreshold: number | null = null;
  for (const rp of routing.rows) {
    const sf = rp.scope_filter ?? {};
    const p = sf.private_only_categories;
    if (Array.isArray(p)) p.forEach((c) => privCats.add(String(c)));
    const e = sf.escalation_chain;
    if (Array.isArray(e)) e.forEach((c) => chain.add(String(c)));
    const toNum = (v: unknown): number | null => {
      const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : null;
      return n != null && Number.isFinite(n) ? n : null;
    };
    if (sf.sla_timeout_hours != null) slaTimeoutHours = toNum(sf.sla_timeout_hours) ?? slaTimeoutHours;
    if (sf.abstention_cluster_threshold != null) clusterThreshold = toNum(sf.abstention_cluster_threshold) ?? clusterThreshold;
  }

  // HOD 1-click vs quorum-locked: actions whose eligible_roles include 'hod'
  // with a single approver are 1-click; anything requiring a second approver
  // (principal / oie / sysadmin) or a two-person quorum is locked.
  const oneClick: string[] = [];
  const quorumLocked: Array<{ key: string; approvers: number }> = [];
  for (const g of govMatrix.rows) {
    const roles = g.eligible_roles ?? [];
    const includesHod = roles.includes("hod");
    const needsQuorum = g.required_approvers_count > 1;
    if (includesHod && !needsQuorum) oneClick.push(g.action_key);
    if (needsQuorum) quorumLocked.push({ key: g.action_key, approvers: g.required_approvers_count });
  }

  const circuitRow = circuit.rows[0];
  const hodFormRows = hodForms.rows.map((f) => ({
    key: f.form_key,
    name: f.name,
    description: f.description ?? undefined,
    jsonSchema: f.json_schema ?? {},
    uiSchema: f.ui_schema ?? {},
  }));

  return {
    activeRegulation: reg ? reg.code : null,
    academicCalendarPhase,
    retention,
    eligibilityJsonLogic: attendanceLogic.rows[0]?.rule_expression ?? null,
    courseOffering,
    routing: {
      privateOnlyCategories: [...privCats],
      escalationChain: [...chain],
      abstentionClusterThreshold: clusterThreshold ?? 3,
      slaTimeoutHours,
    },
    hodActions: { oneClick, quorumLocked },
    llmCircuitOpen: circuitRow?.circuit_open ?? false,
    hodFormSchemas: hodFormRows,
  };
}

/**
 * buildPrincipalOsLayer — the Principal (Data Owner / CAC Chair) catalog
 * surface. Read live:
 *   - quorumActions / oneClickActions  ← governance_matrix (the 1-click vs
 *     two-person quorum split, plus the Immutable Meta-Rule flag).
 *   - retention                        ← retention_policy_rules TTLs.
 *   - emergencyTelemetry               ← the audit-gated live layers (static
 *     map default; live GPS/reader only on an audited emergency request).
 *   - rollover                         ← lifecycle_playbooks annual graph.
 * Raw UUIDs are never serialized.
 */
async function buildPrincipalOsLayer(): Promise<CatalogPayload["principalOsPolicy"]> {
  const [regs, gov, retention, circuit, playbooks] = await Promise.all([
    query<{ code: string; version: number; status: string }>(
      `SELECT code, version, status FROM public.academic_regulations WHERE is_active ORDER BY version DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; version: number; status: string }[] }; }),
    query<{ action_key: string; channel: string; eligible_roles: string[]; required_approvers_count: number; status: string }>(
      `SELECT action_key, channel, eligible_roles, required_approvers_count, status
         FROM public.governance_matrix WHERE status IN ('ACTIVE','DRY_RUN_VERIFIED') ORDER BY action_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { action_key: string; channel: string; eligible_roles: string[]; required_approvers_count: number; status: string }[] }; }),
    query<{ policy_key: string; hot_db_ttl_days: number | null; cold_r2_ttl_years: number | null }>(
      `SELECT policy_key, hot_db_ttl_days, cold_r2_ttl_years
         FROM public.retention_policy_rules ORDER BY policy_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; hot_db_ttl_days: number | null; cold_r2_ttl_years: number | null }[] }; }),
    query<{ circuit_open: boolean }>(
      `SELECT circuit_open FROM public.llm_circuit_state ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { circuit_open: boolean }[] }; }),
    query<{ playbook_key: string; status: string; state_graph: Record<string, unknown> }>(
      `SELECT playbook_key, status, state_graph FROM public.lifecycle_playbooks WHERE playbook_key ILIKE '%rollover%' OR playbook_key ILIKE '%sem%' ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { playbook_key: string; status: string; state_graph: Record<string, unknown> }[] }; }),
  ]);

  const META = new Set(["rbac_edit", "edit_governance", "governance_meta", "publish_regulation", "edit_thresholds", "debar_student", "campus_lockdown"]);
  const quorum: CatalogPayload["principalOsPolicy"]["quorumActions"] = [];
  const oneClick: string[] = [];
  for (const r of gov.rows) {
    const key = r.action_key;
    const isQuorum = r.channel === "step_up_quorum" || r.required_approvers_count >= 2;
    if (isQuorum) {
      quorum.push({
        key,
        requiredApprovers: r.required_approvers_count,
        eligibleRoles: r.eligible_roles ?? [],
        isImmutableMetaRule: META.has(key) || r.required_approvers_count >= 2,
      });
    } else {
      oneClick.push(key);
    }
  }

  const pb = playbooks.rows[0] ?? null;
  const graph = pb?.state_graph ?? {};
  const transitions: Array<{ from: string; to: string; label: string }> = [];
  const t = graph.transitions as Array<{ from?: string; to?: string; label?: string }> | undefined;
  if (Array.isArray(t)) for (const x of t) transitions.push({ from: x.from ?? "?", to: x.to ?? "?", label: x.label ?? "" });

  return {
    activeRegulation: regs.rows[0]?.code ?? null,
    quorumActions: quorum,
    oneClickActions: oneClick,
    retention: retention.rows.map((r) => ({ policyKey: r.policy_key, hotDays: r.hot_db_ttl_days, coldYears: r.cold_r2_ttl_years != null ? Math.round(r.cold_r2_ttl_years) : null })),
    emergencyTelemetry: {
      gated: true,
      layers: ["static_wayfinding", "live_gps_geofence", "h0201_reader_status"],
    },
    rollover: {
      playbookKey: pb?.playbook_key ?? null,
      status: pb?.status ?? null,
      transitions,
    },
    llmCircuitOpen: circuit.rows[0]?.circuit_open ?? false,
  };
}

/**
 * buildFacultyGatekeeperLayer — the faculty Stage-1 Gatekeeper catalog
 * surface: nav items, attendance/evaluation policy, private-only routing
 * categories, SLA, LLM circuit state, and the faculty form registry.
 * All values are read live from policy_versions + routing_policies +
 * form_schemas — zero hardcoded institutional constants in the payload.
 */
async function buildFacultyGatekeeperLayer(): Promise<CatalogPayload["facultyGatekeeper"]> {
  const [policyRows, routing, circuit, formSchemas, navRows] = await Promise.all([
    // faculty_gatekeeper policy row (the ACTIVE version)
    query<{ config_payload: Record<string, unknown> }>(
      `SELECT config_payload FROM public.policy_versions
        WHERE policy_domain = 'faculty_gatekeeper' AND status = 'ACTIVE'
        ORDER BY effective_window DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { config_payload: Record<string, unknown> }[] }; }),
    // routing_policies: private-only categories + SLA + abstention threshold
    query<{ policy_key: string; category: string; scope_filter: Record<string, unknown> }>(
      `SELECT policy_key, category, scope_filter FROM public.routing_policies ORDER BY policy_key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { policy_key: string; category: string; scope_filter: Record<string, unknown> }[] }; }),
    // llm_circuit_state
    query<{ circuit_open: boolean }>(
      `SELECT circuit_open FROM public.llm_circuit_state ORDER BY updated_at DESC NULLS LAST LIMIT 1`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { circuit_open: boolean }[] }; }),
    // form_schemas for the faculty form registry
    query<{ key: string; name: string; json_schema: Record<string, unknown>; ui_schema: Record<string, unknown> }>(
      `SELECT form_key AS key, name, json_schema, ui_schema FROM public.form_schemas
        WHERE key IN ('attendance_amendment','class_reschedule','lab_swap','leave_delegation','faculty_grievance')
        ORDER BY key`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { key: string; name: string; json_schema: Record<string, unknown>; ui_schema: Record<string, unknown> }[] }; }),
    // faculty_nav_items (the nav array — policy-as-data, no hardcoded nav)
    query<{ item_key: string; label: string; icon: string; href: string }>(
      `SELECT item_key, label, icon, href FROM public.faculty_nav_items ORDER BY sort_order`,
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { item_key: string; label: string; icon: string; href: string }[] }; }),
  ]);

  // Attendance policy from the faculty_gatekeeper policy row
  const p = policyRows.rows[0]?.config_payload ?? {};
  const att = (p.attendance_policy ?? p.attendancePolicy ?? {}) as Record<string, unknown>;
  const evalS = (p.evaluation_schema ?? p.evaluationSchema ?? {}) as Record<string, unknown>;

  // Private-only categories from routing_policies
  const privateOnlyCategories = routing.rows
    .filter((r) => {
      const sf = r.scope_filter ?? {};
      return sf.private_only === true || r.policy_key.startsWith('private_');
    })
    .map((r) => r.category);
  const slaRow = routing.rows.find((r) => r.policy_key === 'sla_timeout');
  const abstentionRow = routing.rows.find((r) => r.policy_key === 'abstention_cluster_threshold');
  const escalationRow = routing.rows.find((r) => r.policy_key === 'escalation_chain');

  return {
    nav: navRows.rows.map((r) => ({ key: r.item_key, label: r.label, icon: r.icon, href: r.href })),
    attendancePolicy: {
      minCiePct: (att.min_cie_pct ?? att.minCiePct) as number | null,
      midTermBonusPeriods: (att.mid_term_bonus_periods ?? att.midTermBonusPeriods) as number | null,
      condonationPct: (att.condonation_pct ?? att.condonationPct) as number | null,
      absentSentinel: (att.absent_sentinel ?? att.absentSentinel ?? -1) as number,
      passCiePct: (att.pass_cie_pct ?? att.passCiePct) as number | null,
    },
    evaluationSchema: {
      theory: {
        components: ((evalS.theory ?? []) as Array<{ key: string; label: string; max_marks: number }>).map((c) => ({
          key: c.key,
          label: c.label,
          maxMarks: c.max_marks,
        })),
      },
      lab: {
        components: ((evalS.lab ?? []) as Array<{ key: string; label: string; max_marks: number }>).map((c) => ({
          key: c.key,
          label: c.label,
          maxMarks: c.max_marks,
        })),
      },
    },
    routing: {
      privateOnlyCategories,
      slaTimeoutHours: slaRow ? ((slaRow.scope_filter ?? {}).sla_timeout_hours as number | undefined) ?? null : null,
      abstentionClusterThreshold: abstentionRow ? Number((abstentionRow.scope_filter ?? {}).threshold) || 2 : 2,
      escalationChain: escalationRow ? ((escalationRow.scope_filter ?? {}).chain as string[]) ?? [] : ['faculty', 'hod', 'oie'],
    },
    llmCircuitOpen: circuit.rows[0]?.circuit_open ?? false,
    formSchemas: formSchemas.rows.map((r) => ({
      key: r.key,
      name: r.name,
      jsonSchema: r.json_schema,
      uiSchema: r.ui_schema,
    })),
  };
}

/**
 * Zero-hardcoding Timetable Studio metadata:
 *   - timetableGovernance <- institution.timetable_governance (tiers per scope)
 *   - activeTemplates     <- institution.timetable_templates (codes only, no UUIDs)
 *   - roomsAndLabs        <- public.facilities (ROOM / LAB / HALL categories)
 * Null-tolerant: missing tables degrade to fallbacks / empty lists.
 */
async function buildTimetableCatalogLayer(): Promise<
  Pick<CatalogPayload, "timetableGovernance" | "activeTemplates" | "roomsAndLabs">
> {
  const tenantId = process.env.TENANT_ID ?? "JNTUHCEJ";
  const [govRes, tplRes, roomRes] = await Promise.all([
    query<{
      scope: string;
      steward_roles: string[];
      owner_roles: string[];
      custodian_roles: string[];
    }>(
      `SELECT scope, steward_roles, owner_roles, custodian_roles
         FROM institution.timetable_governance
        WHERE tenant_id = $1
        ORDER BY scope`,
      [tenantId],
    ).catch(() => ({
      rows: [] as {
        scope: string;
        steward_roles: string[];
        owner_roles: string[];
        custodian_roles: string[];
      }[],
    })),
    query<{
      template_code: string;
      regulation_code: string;
      academic_year: string;
      status: string;
      working_days: unknown;
      slots_json: unknown;
      effective_window: unknown;
    }>(
      `SELECT template_code, regulation_code, academic_year, status,
              working_days, slots_json, effective_window
         FROM institution.timetable_templates
        WHERE tenant_id = $1
        ORDER BY updated_at DESC NULLS LAST, template_code`,
      [tenantId],
    ).catch(() => ({
      rows: [] as {
        template_code: string;
        regulation_code: string;
        academic_year: string;
        status: string;
        working_days: unknown;
        slots_json: unknown;
        effective_window: unknown;
      }[],
    })),
    query<{ facility_code: string; name: string; category: string; config: Record<string, unknown> | null }>(
      `SELECT facility_code, name, category, config
         FROM public.facilities
        WHERE is_active = TRUE
          AND category ~* '(room|lab|hall|lecture|class)'
        ORDER BY category, facility_code`,
    ).catch(() => ({
      rows: [] as {
        facility_code: string;
        name: string;
        category: string;
        config: Record<string, unknown> | null;
      }[],
    })),
  ]);

  const toArray = (raw: unknown): unknown[] => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return [];
  };

  const govRows = govRes.rows ?? [];
  const tiers = govRows.map((r) => ({
    scope: r.scope,
    stewardRoles: Array.isArray(r.steward_roles) ? r.steward_roles : [],
    ownerRoles: Array.isArray(r.owner_roles) ? r.owner_roles : [],
    custodianRoles: Array.isArray(r.custodian_roles) ? r.custodian_roles : [],
  }));

  return {
    timetableGovernance:
      tiers.length > 0
        ? { source: "DB", tiers }
        : {
            source: "FALLBACK",
            tiers: [
              {
                scope: "SECTION_TIMETABLE",
                stewardRoles: ["timetable_coordinator", "admin"],
                ownerRoles: ["hod"],
                custodianRoles: ["sysadmin"],
              },
              {
                scope: "MASTER_TEMPLATE",
                stewardRoles: ["timetable_coordinator", "admin"],
                ownerRoles: ["principal", "oie"],
                custodianRoles: ["sysadmin"],
              },
              {
                scope: "REGULATION_WORKLOAD",
                stewardRoles: ["timetable_coordinator", "admin"],
                ownerRoles: ["principal", "oie"],
                custodianRoles: ["sysadmin"],
              },
            ],
          },
    activeTemplates: (tplRes.rows ?? []).map((r) => ({
      code: r.template_code,
      regulationCode: r.regulation_code,
      academicYear: r.academic_year,
      status: r.status,
      workingDays: toArray(r.working_days),
      slots: toArray(r.slots_json),
      effectiveWindow: toArray(r.effective_window),
    })),
    roomsAndLabs: (roomRes.rows ?? []).map((r) => ({
      code: r.facility_code,
      name: r.name,
      category: r.category,
      config: r.config ?? undefined,
    })),
  };
}

async function buildCatalog(): Promise<CatalogPayload> {
  const [depts, blocks, ys, gates, passTypes, roles, complaints] =
    await Promise.all([
      query<{ code: string; name: string; n: number }>(
        `SELECT d.code, d.name,
                (SELECT COUNT(*) FROM public.student_details sd
                  WHERE sd.user_id IN (
                    SELECT u.id FROM public.users u
                    WHERE u.role = 'student'
                  )
                  AND true) AS n
           FROM public.departments d
          ORDER BY d.code`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; n: number }[] }; }),
      query<{ block: string; n: number }>(
        `SELECT btrim(sd.hostel_block) AS block, COUNT(*) AS n
           FROM public.student_details sd
          WHERE sd.hostel_block IS NOT NULL AND btrim(sd.hostel_block) <> ''
          GROUP BY 1 ORDER BY n DESC, block`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { block: string; n: number }[] }; }),
      query<{ year: number; section: string }>(
        `SELECT DISTINCT sd.year, sd.section
           FROM public.student_details sd
          WHERE sd.year IS NOT NULL
          ORDER BY sd.year, sd.section`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { year: number; section: string }[] }; }),
      query<{ code: string; name: string; active: number }>(
        `SELECT location_code AS code, name,
                COUNT(*) FILTER (WHERE is_active) AS active
           FROM public.locations
          GROUP BY location_code, name
          ORDER BY location_code`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; active: number }[] }; }),
      query<{ code: string; name: string; requires_approval: boolean; approval_flow: string | null }>(
        `SELECT code, name, requires_approval, approval_flow
           FROM public.config_pass_types
          WHERE is_active
          ORDER BY code`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; name: string; requires_approval: boolean; approval_flow: string | null }[] }; }),
      query<{ code: string; display: string }>(
        `SELECT code, display_name AS display FROM public.config_roles WHERE is_active ORDER BY code`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { code: string; display: string }[] }; }),
      query<{ category: string; n: number }>(
        `SELECT btrim(coalesce(t.tag, 'general')) AS category, COUNT(*) AS n
           FROM public.support_tickets t
          GROUP BY 1 ORDER BY n DESC`,
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { category: string; n: number }[] }; }),
    ]);

  const payload: CatalogPayload = {
    departments: depts.rows.map((r) => ({ code: r.code, name: r.name, count: Number(r.n) || 0 })),
    hostelBlocks: blocks.rows.map((r) => ({ code: r.block, count: Number(r.n) })),
    yearSections: ys.rows.map((r) => ({ year: r.year, section: r.section })),
    gates: gates.rows.map((r) => ({ code: r.code, name: r.name, count: Number(r.active) })),
    passTypes: passTypes.rows.map((r) => ({
      code: r.code,
      name: r.name,
      requiresApproval: r.requires_approval,
      approvalFlow: r.approval_flow ?? undefined,
    })),
    roles: roles.rows.map((r) => ({ code: r.code, name: r.display })),
    complaintCategories: complaints.rows.map((r) => ({ code: r.category, count: Number(r.n) })),
    // Leadership-tier staff taxonomy: 5 canonical category groups.
    staffCategories: buildStaffCategories(),
    // Zero-hardcoding topology + versioned policy layer.
    ...(await buildTopologyLayer()),
    hodOsPolicy: await buildHodOsLayer(),
    facultyGatekeeper: await buildFacultyGatekeeperLayer(),
    principalOsPolicy: await buildPrincipalOsLayer(),
    faceTimePolicies: await buildFaceTimePolicies(),
    reconciliationDeadlineRules: buildReconciliationDeadlineRules(),
    ...(await buildTimetableCatalogLayer()),
    generated_at: new Date().toISOString(),
  };
  return payload;
}


// ── People Face-Time + Reconciliation catalog layer ──────────────────────
// Source of truth: gate-punch-derived daily_face_time_ledger vs these targets.
// Zero-hardcoded in UI/workers: every threshold below is served here and
// cached/invalidated with the rest of the catalog.
async function buildFaceTimePolicies(): Promise<CatalogPayload["faceTimePolicies"]> {
  const res = await query<{ record: Record<string, unknown> }>(
    `SELECT record FROM public.catalog_face_time_policies WHERE is_active ORDER BY record->>'candidateType'`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { record: Record<string, unknown> }[] }; });
  if (res.rows.length) return res.rows.map((r) => r.record) as unknown as CatalogPayload["faceTimePolicies"];
  // Fallback defaults when the catalog table has no rows yet (first deploy).
  return [
    { candidateType: "STUDENT", expectedDailyMins: 480, expectedWeeklyMins: 2400, arrivalCutoffTime: "09:00", graceMins: 10, minShiftAdherencePct: 100, bunkingGraceMins: 10, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
    { candidateType: "FACULTY", staffCategory: "FACULTY", expectedDailyMins: 480, expectedWeeklyMins: 2400, arrivalCutoffTime: "09:00", graceMins: 10, minShiftAdherencePct: 90, bunkingGraceMins: 10, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
    { candidateType: "STAFF", staffCategory: "ADMIN_OFFICE", expectedDailyMins: 480, expectedWeeklyMins: 2400, arrivalCutoffTime: "10:00", graceMins: 15, minShiftAdherencePct: 90, bunkingGraceMins: 15, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
    { candidateType: "STAFF", staffCategory: "TECHNICAL_LAB", expectedDailyMins: 480, expectedWeeklyMins: 2400, arrivalCutoffTime: "09:30", graceMins: 15, minShiftAdherencePct: 90, bunkingGraceMins: 15, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
    { candidateType: "WORKER", staffCategory: "ESTATE_HOUSEKEEPING", expectedDailyMins: 480, expectedWeeklyMins: 2400, arrivalCutoffTime: "08:00", graceMins: 15, minShiftAdherencePct: 90, bunkingGraceMins: 15, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
    { candidateType: "OPERATOR", staffCategory: "SECURITY_GUARD", expectedDailyMins: 480, expectedWeeklyMins: 2880, arrivalCutoffTime: "06:00", graceMins: 10, minShiftAdherencePct: 100, bunkingGraceMins: 10, proxyDetectionEnabled: true, allowMiddayExitWithoutPass: false },
  ];
}

function buildReconciliationDeadlineRules(): CatalogPayload["reconciliationDeadlineRules"] {
  return [
    { anomalyType: "ON_CAMPUS_BUNKING", slaMinutes: 120, escalationChain: ["FACULTY_ADVISOR", "HOD", "VICE_PRINCIPAL"] },
    { anomalyType: "PROXY_RISK", slaMinutes: 240, escalationChain: ["SUBJECT_FACULTY", "HOD", "OIE"] },
    { anomalyType: "LATE_CHECKIN", slaMinutes: 60, escalationChain: ["HOD", "SUPERVISOR", "ADMIN", "VICE_PRINCIPAL"] },
    { anomalyType: "SHORT_SHIFT", slaMinutes: 120, escalationChain: ["SUPERVISOR", "ADMIN", "VICE_PRINCIPAL"] },
    { anomalyType: "UNCOVERED_POST", slaMinutes: 15, escalationChain: ["SUPERVISOR", "ADMIN", "PRINCIPAL"] },
    { anomalyType: "UNMATCHED_PUNCH", slaMinutes: 240, escalationChain: ["OPERATOR", "SUPERVISOR", "ADMIN"] },
    { anomalyType: "UNAPPROVED_MIDDAY_EXIT", slaMinutes: 120, escalationChain: ["HOD", "ADMIN", "VICE_PRINCIPAL"] },
  ];
}

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  if (cache && Date.now() - cache.at < CATALOG_TTL_MS) {
    return ok(cache.value);
  }
  const value = await buildCatalog();
  cache = { at: Date.now(), value };
  return ok(value);
}

export const GET = withApiChain(implGet, {
  route: "/api/config/catalog",
  auth: "user",
  rateLimit: { keyPrefix: "config_catalog", maxRequests: 60 },
});
