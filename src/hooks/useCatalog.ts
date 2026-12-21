"use client";

import { useApiResource } from "@/hooks/useApiResource";

/**
 * useCatalog — the zero-hardcoding metadata hook. The frontend is a pure
 * schema-driven renderer: every dropdown / filter pill / Kanban column /
 * lockdown target picker / analytics grouping reads from here instead of a
 * static array. Backed by GET /api/config/catalog (live DB, short TTL cache).
 *
 * Returns null while loading / on error; consumers render an explicit
 * "no data" state rather than fabricating a default list.
 */
export interface CatalogItem {
  code: string;
  name?: string;
  count?: number;
}
export interface Catalog {
  departments: CatalogItem[];
  hostelBlocks: CatalogItem[];
  yearSections: { year: number; section: string }[];
  gates: CatalogItem[];
  passTypes: Array<{
    code: string;
    name: string;
    requiresApproval?: boolean;
    approvalFlow?: string;
  }>;
  roles: CatalogItem[];
  complaintCategories: CatalogItem[];
  // Zero-hardcoding topology + versioned policy (code-keyed, no raw UUIDs).
  orgUnits: Array<{ code: string; name: string; type: string }>;
  facilities: Array<{ code: string; name: string; category: string; config?: Record<string, unknown> }>;
  activeRegulations: Array<{ code: string; version: number; status: string }>;
  /** Multi-branch / multi-regulation catalog layer (zero-hardcoding). */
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
  /** JSON Schema + UI Schema form registry (form_schemas, migration 59). */
  formSchemas: Array<{
    key: string;
    name: string;
    description?: string;
    jsonSchema: Record<string, unknown>;
    uiSchema: Record<string, unknown>;
    workflowCode?: string | null;
    bypassStaging: boolean;
  }>;
  /** Exam-eligibility thresholds for the client What-If simulator. */
  examEligibility: {
    eligibleMinPct: number | null;
    condonationMinPct: number | null;
    requireFeesPaid: boolean;
    requireAcademicActive: boolean;
  };
  routingPolicies: Array<{ key: string; category: string; stage1: string; status: string; version: number }>;
  governanceMatrix: Array<{ key: string; channel: string; approvers: number; status: string; version: number }>;
  retentionRules: Array<{ key: string; artifact: string; hotDays: number; coldYears: number; status: string }>;
  spatialPolicies: Array<{ key: string; role: string; layers: string[]; status: string }>;
  programBlueprints: Array<{
    code: string;
    name: string;
    totalSemesters: number;
    entrySemester: number;
    componentTypes: string[];
    status: string;
  }>;
  subjectEquivalency: Array<{
    key: string;
    source: string;
    target: string;
    credits: number;
    status: string;
  }>;
  lifecyclePlaybooks: Array<{
    key: string;
    trigger: string;
    onCompletion: string | null;
    onDetention: string | null;
    status: string;
  }>;
  integrationAdapters: Array<{
    key: string;
    direction: string;
    transport: string;
    status: string;
  }>;
  /**
   * Facility + mess billing policy layer (system_settings + facilities
   * config): daily mess rate, rebate floor, curfew, gate mode. The student
   * mess/rebate UI renders from this — zero hardcoded rates or day-counts.
   */
  facilitiesConfig: {
    messDailyRateInr: number;
    messRebateMinConsecutiveDays: number;
    curfewTime: string | null;
    gateMode: string;
    hardware_debounce_sec: number | null;
    gps_accuracy_cutoff_m: number | null;
    hostelCurfewTimes: Record<string, string>;
    girls_hostel_curfew: string | null;
    boys_hostel_curfew: string | null;
  };
  /**
   * HOD OS policy layer — every threshold the HOD screens render (eligibility
   * JSONLogic, course-offering rules, routing/escalation, HOD form schemas,
   * LLM circuit state, HOD 1-click vs quorum governance scope). Zero
   * hardcoding: the HOD UI is a pure schema renderer on this object.
   */
  hodOsPolicy: {
  activeRegulation: string | null;
  /** Academic calendar phase — drives the context-shifting hero. */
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
  /**
   * Principal (Data Owner / CAC Chair) OS policy layer — the two-person quorum
   * split (1-click vs StepUpModal quorum), retention TTLs, audit-gated
   * emergency telemetry, and the declarative annual-rollover playbook. Zero
   * hardcoding: the Principal UI renders these live, not static arrays.
   */
  principalOsPolicy: {
    activeRegulation: string | null;
    quorumActions: Array<{
      key: string;
      requiredApprovers: number;
      eligibleRoles: string[];
      isImmutableMetaRule: boolean;
    }>;
    oneClickActions: string[];
    retention: Array<{ policyKey: string; hotDays: number | null; coldYears: number | null }>;
    emergencyTelemetry: { gated: boolean; layers: string[] };
    rollover: {
      playbookKey: string | null;
      status: string | null;
      transitions: Array<{ from: string; to: string; label: string }>;
    };
    llmCircuitOpen: boolean;
  };
  /**
   * Leadership-tier staff category taxonomy (5-group). The Principal /
   * Admin "People → Staff" roster view renders its category groups from
   * this instead of a static array. Read live; falls back to a canonical
   * default server-side when the table is absent.
   */
  staffCategories: Array<{
    key: string;
    label: string;
    order: number;
    roles: string[];
  }>;
  /**
   * Faculty Stage-1 Gatekeeper policy layer — nav, attendance/evaluation
   * policy, private-only categories, SLA, LLM circuit, form registry.
   * Read live from policy_versions; zero hardcoded constants in UI.
   */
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
  roomsAndLabs: Array<{
    code: string;
    name: string;
    category: string;
    config?: Record<string, unknown>;
  }>;
  generated_at: string;
}

export function useCatalog(enabled = true): {
  catalog: Catalog | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
} {
  const { data, loading, error, refresh } = useApiResource<{
    success: boolean;
    data: Catalog;
  }>("/api/config/catalog", { ttlMs: 60_000, enabled });
  return {
    catalog: data?.data ?? null,
    loading,
    error: error ?? null,
    refresh,
  };
}
