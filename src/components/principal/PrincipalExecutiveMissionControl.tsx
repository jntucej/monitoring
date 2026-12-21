"use client";
import React, { useState, useEffect, useMemo } from "react";
import { useCatalog } from "@/hooks/useCatalog";
import {
  ShieldCheck,
  ShieldAlert,
  Activity,
  Scale,
  MapPin,
  Users,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  RotateCcw,
  Sliders,
  Search,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  Clock,
  Sparkles,
  Database,
  Server,
  Eye,
  EyeOff,
  Sun,
  Moon,
  GitBranch,
  UserCheck,
  Briefcase,
  Award,
  DollarSign,
  Download,
  KeyRound,
  Info,
  X,
  Plus,
  Check,
  Siren,
  BookOpen,
  Flame,
  TrendingUp,
  Layers,
  GraduationCap,
  Wrench,
  Building,
  FileCheck2,
  Cpu,
  Network,
  ClipboardCheck,
  Send,
  UserCog,
  CheckSquare,
  CornerUpLeft,
  Forward,
  Unlock,
  BellRing,
  FilePlus2,
  ShieldOff,
  Radio,
  RefreshCw,
} from "lucide-react";

/**
 * ============================================================================
 * 1. ZERO-HARDCODED INSTITUTIONAL CATALOG (GET /api/config/catalog)
 * ============================================================================
 */
const INITIAL_CATALOG = {
  tenant_id: "jntuhcej-autonomous",
  tenant_name: "JNTUH University College of Engineering Jagtial (Autonomous)",
  catalog_version: "v2026.11.30-rev22",
  active_regulation_id: "JJR23",
  identity: { name: "Principal", role: "principal" },
  academic_calendar_phase: "PRE_EXAM_WINDOW", // PRE_SEMESTER_TIMETABLE | NORMAL_WEEKDAY | PRE_EXAM_WINDOW | RESULT_ANALYSIS
  llm_circuit_open: false,
  outbox_dlq_count: 1,
  academic_policy: {
    eligible_min_pct: 75,
    condonation_min_pct: 65,
    active_condonation_fee_inr: 1000,
    min_cie_pct: 35,
    min_combined_pct: 40,
    total_regular_students: 2480,
  },
  facilities_config: {
    girls_hostel_curfew: "21:00",
    boys_hostel_curfew: "22:00",
    mess_rebate_min_days: 3,
    hardware_debounce_sec: 300,
    gps_accuracy_cutoff_m: 30,
  },
  routing_policies: {
    faculty_sla_hours: 24,
    hod_sla_hours: 18,
    oie_sla_hours: 24,
    warden_sla_hours: 6,
    escalation_chain: ["FACULTY", "HOD", "OIE", "VICE_PRINCIPAL", "PRINCIPAL"],
  },
  retention_policies: [
    {
      domain: "Casual Class & Hostel Chat",
      hot_tier: "30 days post-results (PostgreSQL)",
      cold_tier: "1 year encrypted archive (Cloudflare R2)",
      record_count: "148,920 msgs",
      status: "SYNCED",
    },
    {
      domain: "Official Circulars & Constraint Answers",
      hot_tier: "1 year hot (PostgreSQL + pgvector)",
      cold_tier: "8 years immutable archive (Cloudflare R2)",
      record_count: "4,312 artifacts",
      status: "VERIFIED",
    },
    {
      domain: "Quorum Sign-Offs, Rollbacks & Noted Audits",
      hot_tier: "1 year hot (PostgreSQL WORM)",
      cold_tier: "8 years NAAC/NBA/AISHE ledger (R2)",
      record_count: "9,845 entries",
      status: "VERIFIED",
    },
    {
      domain: "CIE Marks, Attendance Locks & Transcripts",
      hot_tier: "1 year hot (PostgreSQL)",
      cold_tier: "8 years statutory exam archive (R2)",
      record_count: "62,410 records",
      status: "VERIFIED",
    },
  ],
  governance_matrix: [
    {
      action_key: "governance_matrix_edit",
      label: "Modify Governance Matrix (Immutable Meta-Rule)",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "SYSADMIN"],
      immutable_meta_rule: true,
      description: "Cannot be downgraded below Principal + Sysadmin Two-Person Quorum.",
    },
    {
      action_key: "publish_regulation",
      label: "Publish / Amend Academic Regulation (JJR23 -> JJR27)",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "OIE"],
      immutable_meta_rule: false,
      description: "Requires Pre-Activation Linter, Dry-Run Delta, and OIE + Principal quorum.",
    },
    {
      action_key: "edit_thresholds_or_fees",
      label: "Modify Attendance Thresholds or Condonation Fee Slabs",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "OIE"],
      immutable_meta_rule: false,
      description: "Requires CAC resolution reference and Dry-Run cohort delta preview.",
    },
    {
      action_key: "debarred_status_override",
      label: "Modify Student DEBARRED / Malpractice Hold Status",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "OIE"],
      immutable_meta_rule: false,
      description: "High-risk statutory override requiring documented committee minutes.",
    },
    {
      action_key: "campus_lockdown_control",
      label: "Initiate or Lift Scoped/Global Campus Lockdown",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "CHIEF_WARDEN"],
      immutable_meta_rule: false,
      description: "Overrides H0201 gate schedules across selected blocks or full perimeter.",
    },
    {
      action_key: "execute_annual_rollover",
      label: "Execute Annual Semester / Alumni Rollover Playbook",
      tier: "step_up_quorum",
      quorum_roles: ["PRINCIPAL", "OIE"],
      immutable_meta_rule: false,
      description: "Promotes cohorts, archives graduated batches to ALUMNI_READONLY.",
    },
    {
      action_key: "activate_leave_delegate",
      label: "Activate Officer Leave Delegate & SLA Window",
      tier: "telegram_1click",
      quorum_roles: ["PRINCIPAL"],
      immutable_meta_rule: false,
      description: "Routes open deadline_watches to nominated colleague with auto-expiry.",
    },
    {
      action_key: "issue_or_recall_circular",
      label: "Issue Official Circular or Execute Recall Cascade",
      tier: "telegram_1click",
      quorum_roles: ["PRINCIPAL"],
      immutable_meta_rule: false,
      description: "Publishes constraint-tagged notice or tombstones recalled RAG chunks.",
    },
  ],
};

/**
 * ============================================================================
 * 2. COMPLETE ENDPOINT & ROUTE COVERAGE REGISTRY (21 ENDPOINTS)
 * ============================================================================
 */
const PRINCIPAL_API_COVERAGE = [
  { method: "GET", path: "/api/config/catalog", workbench: "Global Kernel", desc: "Zero-hardcoded institutional rules, thresholds, curfews & governance matrix" },
  { method: "GET", path: "/api/principal/dashboard", workbench: "1. Command & Pulse", desc: "Context-shifting hero, 4-card KPI strip, streak, scorecard & campus satisfaction" },
  { method: "GET", path: "/api/principal/state", workbench: "1. Command & Pulse", desc: "Live inside/outside presence split across branches & hostel complexes" },
  { method: "GET", path: "/api/principal/attention", workbench: "1. Command & Pulse", desc: "Executive Focus Zone & keyboard FocusMode triage deck" },
  { method: "GET", path: "/api/principal/inbound", workbench: "1. Command & Pulse", desc: "Vice Principal inbound flag bridge & chain leverage metrics" },
  { method: "GET", path: "/api/principal/catch-up", workbench: "1. Command & Pulse", desc: "SinceLastVisit delta & auto-healed post-lock ticket summary" },
  { method: "GET", path: "/api/principal/week-digest", workbench: "1. Command & Pulse", desc: "Weekly decision velocity, win feed & streak analytics" },
  { method: "POST", path: "/api/principal/policy/lint-and-dryrun", workbench: "2. Policy & Rollover", desc: "Pre-Activation Policy Linter (tstzrange, cohort, role checks) + json-logic-js delta" },
  { method: "POST", path: "/api/principal/policy/publish-or-rollback", workbench: "2. Policy & Rollover", desc: "Atomic policy publish, Redis cache invalidation & 1-click rollback_pointer" },
  { method: "POST", path: "/api/principal/rollover/execute", workbench: "2. Policy & Rollover", desc: "1-Click Annual Rollover Wizard (Sem N->N+1, ALUMNI_READONLY, HOLD_COHORT)" },
  { method: "POST", path: "/api/principal/quorum/sign", workbench: "3. Quorum & Delegates", desc: "StepUpModal Two-Person Quorum co-sign for DEBARRED, overrides & meta-rule" },
  { method: "GET/POST", path: "/api/principal/escalations", workbench: "3. Quorum & Delegates", desc: "Escalated & SLA-breached institutional cases triage & batch resolution" },
  { method: "GET/POST", path: "/api/principal/delegations", workbench: "3. Quorum & Delegates", desc: "Leave delegate nominations, SLA timeout_hours & auto-expiry health" },
  { method: "GET", path: "/api/principal/decisions", workbench: "3. Quorum & Delegates", desc: "Decision history ledger & institutional case outcomes" },
  { method: "GET", path: "/api/principal/people-register", workbench: "4. People & Hierarchy", desc: "Unified Students, Faculty (9:40 AM), Staff (4 desks) & Workers register + Hierarchy" },
  { method: "GET", path: "/api/principal/academic-council", workbench: "5. Council, Budget & HR", desc: "6-Dept health matrix, BoS/IQAC resolutions, Exam Cell & Hall Ticket clearances" },
  { method: "GET", path: "/api/principal/budget-and-grants", workbench: "5. Council, Budget & HR", desc: "Budget utilization, SBI Collect sync, R&D grants, procurement & HR appraisals" },
  { method: "POST", path: "/api/principal/emergency", workbench: "6. Audited Ops & Map", desc: "Scoped & global campus lockdown control + live blocked-scan monitor" },
  { method: "POST", path: "/api/principal/telemetry/audit-access", workbench: "6. Audited Ops & Map", desc: "Logs immutable Noted audit record before unlocking live H0201 & >30m GPS" },
  { method: "GET", path: "/api/principal/sla-heatmap", workbench: "7. SLA, 8-Yr R2 & Audit", desc: "Interactive 7-stage Authority Bridge SLA bottleneck heatmap & drill-down" },
  { method: "POST", path: "/api/principal/topology-alerts/[id]/note", workbench: "7. SLA, 8-Yr R2 & Audit", desc: "Principal Noted sign-off on SysAdmin 1-Click Topology mutations" },
  { method: "GET", path: "/api/principal/accreditation/export", workbench: "7. SLA, 8-Yr R2 & Audit", desc: "NAAC / NBA / NIRF / AISHE compliance & 8-year cold Cloudflare R2 export" },
];

/**
 * ============================================================================
 * 3. SEED DOMAIN DATA (POLICIES, APPROVALS, PEOPLE, COUNCIL, OPS, AUDIT)
 * ============================================================================
 */
const INITIAL_POLICIES = [
  {
    id: "pol-jjr23-core",
    domain: "Academic Regulation",
    title: "JJR23 Autonomous B.Tech Academic Rules",
    version: "v2.4 (ACTIVE)",
    status: "ACTIVE",
    steward: "OIE (Dr. K. Venkateswarlu)",
    owner: "Principal (CAC Chair)",
    custodian: "Sysadmin",
    effective_from: "2023-08-01",
    effective_to: "2027-07-31",
    scope_filter: "program=B.Tech · cohorts=2023..2026",
    rollback_pointer: "pol-jjr23-v2.3",
    summary: "75% SEE eligibility, 65-74% CAC medical condonation, 160 credits, -1 absent sentinel.",
    linter_checks: [
      { id: "tstz", label: "No overlapping tstzrange on scope_filter", passed: true, detail: "Window 2023-08-01..2027-07-31 isolated cleanly." },
      { id: "cohort", label: "Zero uncovered active cohorts", passed: true, detail: "All 2023, 2024, 2025, 2026 batches covered." },
      { id: "roles", label: "Escalation & CAC roles populated", passed: true, detail: "OIE, HODs, and CAC Chair active." },
    ],
    dry_run_deltas: [
      { metric: "Eligible for SEE (>=75%)", before: 2118, after: 2118, delta: "0" },
      { metric: "CAC Condonation Band (65-74%)", before: 274, after: 274, delta: "0" },
      { metric: "Detained (<65%)", before: 88, after: 88, delta: "0" },
    ],
  },
  {
    id: "pol-jjr27-draft",
    domain: "Academic Regulation",
    title: "JJR27 NEP-Aligned Curriculum & Credit Blueprint",
    version: "v1.0-rc2",
    status: "DRY_RUN_VERIFIED",
    steward: "OIE (Dr. K. Venkateswarlu)",
    owner: "Principal (CAC Chair)",
    custodian: "Sysadmin",
    effective_from: "2027-08-01",
    effective_to: "2031-07-31",
    scope_filter: "program=B.Tech · cohorts=2027+",
    rollback_pointer: "pol-jjr23-core",
    summary: "Cloned from JJR23 with NEP Academic Bank of Credits (ABC) & Minor/Honours exit tracks.",
    linter_checks: [
      { id: "tstz", label: "No overlapping tstzrange on scope_filter", passed: true, detail: "Starts 2027-08-01 after JJR23 intake window." },
      { id: "cohort", label: "Zero uncovered active cohorts", passed: true, detail: "Covers 2027+ intake with subject_equivalency_maps." },
      { id: "roles", label: "Escalation & CAC roles populated", passed: true, detail: "All BoS & OIE roles verified." },
    ],
    dry_run_deltas: [
      { metric: "2027 Incoming Seats Mapped", before: 0, after: 660, delta: "+660" },
      { metric: "Subject Equivalency Bridges", before: 14, after: 22, delta: "+8" },
      { metric: "Active 2023-2026 Students Affected", before: 2480, after: 0, delta: "0 (Isolated)" },
    ],
  },
  {
    id: "pol-condonation-fee",
    domain: "Exam Fee Slab",
    title: "CAC Medical Condonation Fee & Late-Fee Slab Revision",
    version: "v2026.2-draft",
    status: "DRAFT",
    steward: "OIE / Exam Branch",
    owner: "Principal (Finance & CAC)",
    custodian: "Sysadmin",
    effective_from: "2026-12-01",
    effective_to: "2027-06-30",
    scope_filter: "all_programs · semester=ODD_2026",
    rollback_pointer: "pol-fee-2026.1",
    summary: "Updates medical condonation fee to Rs. 1,000 and aligns SBI Collect UTR auto-reconciliation.",
    linter_checks: [
      { id: "tstz", label: "No overlapping tstzrange on scope_filter", passed: true, detail: "Supersedes ODD_2026 slab cleanly." },
      { id: "cohort", label: "SBI Collect adapter idempotency key bound", passed: true, detail: "Bound to {{utr_number}} in processed_events." },
      { id: "roles", label: "Accounts & OIE countersign active", passed: true, detail: "Verified." },
    ],
    dry_run_deltas: [
      { metric: "Students in Condonation Band (65-74%)", before: 274, after: 274, delta: "0" },
      { metric: "Condonation Fee Per Student (INR)", before: 1000, after: 1000, delta: "Rs. 0 (Slab Sync)" },
      { metric: "Auto-Unlock Hall Tickets on Payment", before: 212, after: 274, delta: "+62" },
    ],
  },
];

const INITIAL_APPROVAL_QUEUE = [
  {
    id: "apr-101",
    category: "DEBARRED_OVERRIDE",
    title: "DEBARRED Status Lift — Roll 23JJ1A0542 (CSE III Year)",
    submitted_by: "OIE & CAC Medical Sub-Committee",
    department: "CSE",
    sla_remaining: "03h 40m",
    overdue: false,
    escalated: true,
    requires_quorum: true,
    quorum_partner: "OIE (Dr. K. Venkateswarlu)",
    partner_signed: false,
    impact_summary: "Hospitalization records verified by CAC; restores 67.4% condonation eligibility.",
    endpoint: "POST /api/principal/quorum/sign",
    status: "PENDING",
  },
  {
    id: "apr-102",
    category: "RETROACTIVE_OVERRIDE",
    title: "Retroactive Attendance Credit — NSS National Republic Day Camp (14 Students)",
    submitted_by: "Vice Principal & Sports/NSS Coordinator",
    department: "MULTI-DEPT",
    sla_remaining: "06h 15m",
    overdue: false,
    escalated: true,
    requires_quorum: true,
    quorum_partner: "OIE (Dr. K. Venkateswarlu)",
    partner_signed: true,
    impact_summary: "Shifts 9 students from Condonation (65-74%) into Eligible (>=75%) band.",
    endpoint: "POST /api/principal/quorum/sign",
    status: "PENDING",
  },
  {
    id: "apr-103",
    category: "ESCALATION",
    title: "Inter-Department VLSI Lab Equipment Procurement & BoS Alignment (Rs. 14.5L)",
    submitted_by: "HOD ECE (Dr. R. Srinivas)",
    department: "ECE",
    sla_remaining: "BREACHED (-2h 10m)",
    overdue: true,
    escalated: true,
    requires_quorum: false,
    quorum_partner: null,
    partner_signed: false,
    impact_summary: "VLSI Lab upgrade under TEQIP/R&D grant; requires CAC & Finance approval.",
    endpoint: "POST /api/principal/escalations",
    status: "PENDING",
  },
  {
    id: "apr-104",
    category: "POLICY_PUBLISH",
    title: "Publish JJR27 NEP-Aligned Regulation Blueprint (2027+ Intake)",
    submitted_by: "OIE (Dr. K. Venkateswarlu)",
    department: "ACADEMIC COUNCIL",
    sla_remaining: "18h 00m",
    overdue: false,
    escalated: false,
    requires_quorum: true,
    quorum_partner: "OIE (Dr. K. Venkateswarlu)",
    partner_signed: true,
    impact_summary: "Pre-Activation Linter passed; isolated to 2027+ cohort with 22 equivalency bridges.",
    endpoint: "POST /api/principal/policy/publish-or-rollback",
    status: "PENDING",
  },
  {
    id: "apr-105",
    category: "EMERGENCY",
    title: "Anti-Ragging Zonal Squad Night Patrol Roster Ratification (14 Zones)",
    submitted_by: "Vice Principal & Chief Warden",
    department: "CAMPUS WELFARE",
    sla_remaining: "01h 15m",
    overdue: false,
    escalated: true,
    requires_quorum: false,
    quorum_partner: null,
    partner_signed: false,
    impact_summary: "Assigns 28 senior faculty members across 14 campus & hostel night patrol zones.",
    endpoint: "POST /api/principal/escalations",
    status: "PENDING",
  },
];

const INITIAL_DELEGATIONS = [
  {
    id: "del-1",
    officer: "Dr. A. Sharma (HOD CSE)",
    delegate: "Dr. P. Madhavi (Professor, CSE)",
    reason: "NBA Peer Team Visit — NIT Warangal",
    window: "2026-11-29 -> 2026-12-03",
    sla_timeout_hours: 18,
    status: "ACTIVE",
  },
  {
    id: "del-2",
    officer: "Dr. S. Narayana (Deputy Warden, Boys Hostel B2)",
    delegate: "Mr. K. Ramesh (Assistant Warden)",
    reason: "Medical Leave (3 Days)",
    window: "2026-11-30 -> 2026-12-02",
    sla_timeout_hours: 6,
    status: "PENDING_ACTIVATION",
  },
];

const INITIAL_CIRCULARS = [
  {
    id: "circ-2026-88",
    ref: "JNTUHCEJ/EXAM/2026-27/88",
    title: "B.Tech III & IV Year I-Semester End Examination Hall Ticket & Condonation Schedule",
    issued_by: "Principal & OIE",
    issued_at: "2026-11-26 10:30",
    rag_chunks: 14,
    status: "ACTIVE",
    superseded_by: null,
  },
  {
    id: "circ-2026-84",
    ref: "JNTUHCEJ/ADMIN/2026-27/84",
    title: "Revised Hostel Night Study Hour & H0201 Biometric Curfew Compliance",
    issued_by: "Principal & Chief Warden",
    issued_at: "2026-11-21 16:00",
    rag_chunks: 8,
    status: "ACTIVE",
    superseded_by: null,
  },
];

const PEOPLE_REGISTER = {
  students: [
    { id: "23JJ1A0542", name: "K. Sai Charan", dept: "CSE", year: "III Yr", attendance: 67.4, dues: 0, hostel: "B2-204", status: "CONDONATION", flag: "NONE" },
    { id: "23JJ1A0418", name: "M. Harshitha", dept: "ECE", year: "III Yr", attendance: 88.2, dues: 0, hostel: "G1-112", status: "ELIGIBLE", flag: "NONE" },
    { id: "24JJ1A0209", name: "R. Pranay Kumar", dept: "EEE", year: "II Yr", attendance: 61.0, dues: 1000, hostel: "B1-308", status: "DEBARRED", flag: "ATTENDANCE_HOLD" },
    { id: "22JJ1A1231", name: "T. Divya Sree", dept: "IT", year: "IV Yr", attendance: 91.5, dues: 0, hostel: "G2-219", status: "ELIGIBLE", flag: "NONE" },
    { id: "23JJ1A0355", name: "B. Vamshi Krishna", dept: "MECH", year: "III Yr", attendance: 76.0, dues: 1500, hostel: "Day Scholar", status: "DUES_HOLD", flag: "HOSTEL_FEE_PENDING" },
  ],
  faculty: [
    { id: "FAC-CSE-01", name: "Dr. A. Sharma", dept: "CSE", role: "Professor & HOD", punch_940: "09:28 AM", cie_lock: "LOCKED (100%)", mentees: 18, leave_status: "On Duty (NBA)" },
    { id: "FAC-ECE-04", name: "Dr. R. Srinivas", dept: "ECE", role: "Professor & HOD", punch_940: "09:34 AM", cie_lock: "LOCKED (95%)", mentees: 19, leave_status: "Present" },
    { id: "FAC-IT-02", name: "Dr. N. Kavitha", dept: "IT", role: "Assoc. Prof & HOD", punch_940: "09:31 AM", cie_lock: "LOCKED (100%)", mentees: 16, leave_status: "Present" },
    { id: "FAC-EEE-07", name: "Mr. G. Mahesh", dept: "EEE", role: "Assistant Professor", punch_940: "LATE (09:52)", cie_lock: "OPEN (88%)", mentees: 20, leave_status: "Late Flag" },
  ],
  staff: [
    { id: "STF-ACC-02", name: "Sri P. Narasimha Rao", desk: "Accounts & SBI Collect", punch: "09:35 AM", pending_items: 4, sla_avg: "2.1h", status: "ACTIVE" },
    { id: "STF-ADM-01", name: "Smt. K. Bhavani", desk: "Admissions & Scholarships", punch: "09:30 AM", pending_items: 2, sla_avg: "1.8h", status: "ACTIVE" },
    { id: "STF-EXM-05", name: "Sri V. Rajashekar", desk: "Academic & Exam Section", punch: "09:38 AM", pending_items: 9, sla_avg: "4.6h", status: "OVERLOADED" },
    { id: "STF-LIB-01", name: "Dr. M. Sujatha", desk: "Central Digital Library", punch: "09:25 AM", pending_items: 0, sla_avg: "0.9h", status: "ACTIVE" },
  ],
  workers: [
    { id: "WRK-ELC-03", name: "K. Mallesh", unit: "Electrical & DG Backup", shift: "Morning (06:00-14:00)", active_ticket: "TKT-409: Block-II UPS Check", tasks_done: "6 / 6", sla_status: "PENDING_PROOF" },
    { id: "WRK-PLB-08", name: "B. Yellaiah", unit: "Hostel Water & Plumbing", shift: "General (09:00-17:00)", active_ticket: "TKT-412: G1 RO Filter Valve", tasks_done: "4 / 5", sla_status: "IN_PROGRESS" },
    { id: "WRK-SEC-12", name: "R. Thirupathi", unit: "Main Gate H0201 Security", shift: "Shift-B (14:00-22:00)", active_ticket: "Gate H0201 #G1 Watch", tasks_done: "Active", sla_status: "ON_TIME" },
    { id: "WRK-SAN-19", name: "S. Laxmi", unit: "Girls Hostel Sanitation", shift: "Morning (06:30-14:30)", active_ticket: "None", tasks_done: "8 / 8", sla_status: "ON_TIME" },
  ],
};

const INITIAL_GATES = [
  { id: "H0201-G1", name: "Main North Perimeter Gate", mode: "OPEN", scans_hr: 412, unmatched_exits: 0, latency_ms: 48 },
  { id: "H0201-G2", name: "Boys Hostel Complex Gate (B1/B2/B3)", mode: "OPEN", scans_hr: 289, unmatched_exits: 2, latency_ms: 62 },
  { id: "H0201-G4", name: "Girls Hostel Complex Gate (G1/G2)", mode: "CURFEW", scans_hr: 194, unmatched_exits: 0, latency_ms: 41 },
  { id: "H0201-G5", name: "Academic & Exam Cell Block Gate", mode: "OPEN", scans_hr: 318, unmatched_exits: 0, latency_ms: 53 },
];

const INITIAL_PROCUREMENTS = [
  { id: "PRC-301", title: "ECE VLSI Cadence License Renewal & FPGA Kits", dept: "ECE", amount: "Rs. 14.50L", source: "TEQIP / R&D Grant", status: "PENDING" },
  { id: "PRC-302", title: "CSE High-Performance GPU Inference Node (NAAC Lab)", dept: "CSE", amount: "Rs. 18.20L", source: "Autonomous Corpus", status: "PENDING" },
];

const INITIAL_CASES = [
  { id: "CASE-19", title: "Anti-Ragging Zonal Patrol Audit — Boys Hostel B3", severity: "HIGH", channel: "STATUTORY_DIRECT", sla: "01h 30m", status: "OPEN" },
  { id: "CASE-20", title: "Exam Cell Malpractice Review — II B.Tech Supplementary", severity: "MEDIUM", channel: "CAC_DISCIPLINARY", sla: "05h 00m", status: "OPEN" },
];

const OUTPASS_WATCH_LIST = [
  { id: "PASS-8821", student: "M. Harshitha (23JJ1A0418)", hostel: "Girls Hostel G1", step: "Step 5: Outing Active", due_at: "20:45 IST (Curfew 21:00)", status: "WATCH_OPEN" },
  { id: "PASS-8824", student: "K. Sai Charan (23JJ1A0542)", hostel: "Boys Hostel B2", step: "Step 4: Chief Warden Queue", due_at: "Home Pass (Weekend)", status: "PENDING_WARDEN" },
  { id: "PASS-8819", student: "A. Rohith (24JJ1A0511)", hostel: "Boys Hostel B1", step: "Step 2: Parent OTP Verified", due_at: "Local Outing", status: "STEP2_VERIFIED" },
];

const SLA_HEATMAP_STAGES = [
  { stage: "Faculty Advisor", avg_hrs: 6.2, sla_hrs: 24, breaches: 1 },
  { stage: "HOD Desk", avg_hrs: 11.4, sla_hrs: 18, breaches: 2 },
  { stage: "OIE / Exam Cell", avg_hrs: 19.8, sla_hrs: 24, breaches: 3 },
  { stage: "Deputy Warden", avg_hrs: 4.9, sla_hrs: 6, breaches: 2 },
  { stage: "Chief Warden", avg_hrs: 3.1, sla_hrs: 6, breaches: 0 },
  { stage: "Vice Principal", avg_hrs: 8.5, sla_hrs: 18, breaches: 0 },
  { stage: "Principal Quorum", avg_hrs: 5.4, sla_hrs: 24, breaches: 0 },
];

const INITIAL_TOPOLOGY_ALERTS = [
  {
    id: "topo-901",
    action: "add_course",
    summary: "Sysadmin added B.Tech CSE (AI & Machine Learning) — 60 intake seats",
    actor: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
    timestamp: "2026-11-30 14:12",
    outbox_id: "obx-7741",
    noted: false,
  },
  {
    id: "topo-899",
    action: "add_network",
    summary: "Registered H0201 Terminal #G4 at Girls Hostel Block-II North Gate",
    actor: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
    timestamp: "2026-11-29 17:45",
    outbox_id: "obx-7690",
    noted: true,
  },
];

const INITIAL_AUDIT_TRAIL = [
  {
    id: "aud-504",
    timestamp: "2026-11-30 16:05",
    actor: "Principal (Dr. M. Chandrasekhar)",
    action: "QUORUM_COSIGN_VERIFIED",
    target: "Retroactive NSS Attendance Credit (Batch-A)",
    quorum: "Principal + OIE",
  },
  {
    id: "aud-503",
    timestamp: "2026-11-30 14:12",
    actor: "SYSADMIN",
    action: "TOPOLOGY_MUTATED (add_course)",
    target: "B.Tech CSE (AI & ML) Node",
    quorum: "Sysadmin Exclusive + Principal Audit Alert",
  },
  {
    id: "aud-502",
    timestamp: "2026-11-29 19:20",
    actor: "Principal (Dr. M. Chandrasekhar)",
    action: "POLICY_DRY_RUN_VERIFIED",
    target: "JJR27 NEP-Aligned Regulation Blueprint",
    quorum: "Steward: OIE -> Owner: Principal",
  },
];

const DEPARTMENTS_DATA = [
  { code: "CSE", name: "Computer Science & Engineering", hod: "Dr. A. Sharma", students: 620, attendance_avg: 83.4, cie_lock_pct: 100, satisfaction: 4.6, bos_status: "JJR27 Mapped", grants_inr: "Rs. 42.0L", budget_used_pct: 78 },
  { code: "ECE", name: "Electronics & Communication Engg.", hod: "Dr. R. Srinivas", students: 510, attendance_avg: 80.1, cie_lock_pct: 95, satisfaction: 4.4, bos_status: "JJR27 Mapped", grants_inr: "Rs. 38.5L", budget_used_pct: 82 },
  { code: "EEE", name: "Electrical & Electronics Engg.", hod: "Dr. V. Padmaja", students: 390, attendance_avg: 78.6, cie_lock_pct: 92, satisfaction: 4.3, bos_status: "BoS Review", grants_inr: "Rs. 24.0L", budget_used_pct: 71 },
  { code: "MECH", name: "Mechanical Engineering", hod: "Dr. G. Sudhakar", students: 410, attendance_avg: 79.2, cie_lock_pct: 94, satisfaction: 4.4, bos_status: "JJR27 Mapped", grants_inr: "Rs. 29.0L", budget_used_pct: 74 },
  { code: "IT", name: "Information Technology", hod: "Dr. N. Kavitha", students: 420, attendance_avg: 84.9, cie_lock_pct: 100, satisfaction: 4.7, bos_status: "JJR27 Ready", grants_inr: "Rs. 31.5L", budget_used_pct: 80 },
  { code: "H&S", name: "Humanities & Basic Sciences", hod: "Dr. K. Anuradha", students: 130, attendance_avg: 85.5, cie_lock_pct: 98, satisfaction: 4.5, bos_status: "JJR27 Ready", grants_inr: "Rs. 12.0L", budget_used_pct: 69 },
];

/**
 * ============================================================================
 * MAIN COMPONENT: PrincipalMissionControl
 * ============================================================================
 */
// Pressable Read-Only / Governed Pill (FieldDetailDrawer Trigger).
// Module-scope (was inline in render — react-hooks/static-components):
// a component type created during render resets its state every render.
function PressableGovernedPill({
  label,
  value,
  meta,
  darkMode,
  onInspect,
}: {
  label: string;
  value: React.ReactNode;
  meta?: Record<string, any>;
  darkMode: boolean;
  onInspect: (d: any) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onInspect({ label, value, ...meta })}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
        darkMode
          ? "bg-zinc-900 border-zinc-700/80 text-zinc-200 hover:border-zinc-500"
          : "bg-zinc-100 border-zinc-300 text-zinc-800 hover:border-zinc-400"
      }`}
      title="Press to inspect Steward -> Owner -> Custodian lineage"
    >
      <Lock className="w-3 h-3 opacity-75 shrink-0" />
      <span className="opacity-80">{label}:</span>
      <span className="font-mono tabular-nums font-semibold">{value}</span>
      <Info className="w-3 h-3 opacity-60 shrink-0" />
    </button>
  );
}

export default function PrincipalMissionControl({ live = false, principalState: liveState }: { live?: boolean; principalState?: any }) {
  // Shell & Theme State
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeWorkbench, setActiveWorkbench] = useState("command"); // command | policies | approvals | people | institution | operations | governance
  const [policySubTab, setPolicySubTab] = useState("versions"); // versions | rollover | matrix
  const [peopleSubTab, setPeopleSubTab] = useState("students"); // students | faculty | staff | workers | hierarchy
  const [approvalFilter, setApprovalFilter] = useState("ALL");
  const [selectedApprovals, setSelectedApprovals] = useState<string[]>([]);
  const [peopleSearch, setPeopleSearch] = useState("");

  // Retention & FocusMode Deck State
  const [focusModeOpen, setFocusModeOpen] = useState(false);
  const [focusIndex, setFocusIndex] = useState(0);
  const [streakDays, setStreakDays] = useState(14);
  const [winsFeed, setWinsFeed] = useState([
    "23 Hall Tickets auto-unlocked via post-lock ATTENDANCE_LOCKED amendment loop",
    "100% Girls' Hostel 9:00 PM curfew compliance across 840 residents (7-day streak)",
    "Zero unacknowledged DEAD_LETTER events in domain_outbox",
  ]);

  // Catalog & Domain State
  const [catalog, setCatalog] = useState(INITIAL_CATALOG);

  // Live operational knobs (hardware debounce, GPS accuracy cutoff) are
  // policy-as-data in GET /api/config/catalog — never hardcoded. Falls back
  // to the simulation defaults while the catalog is loading / offline.
  const liveCatalog = useCatalog();
  const liveFacilitiesConfig = liveCatalog.catalog?.facilitiesConfig;
  const effectiveFacilitiesConfig = useMemo(() => {
    if (!liveFacilitiesConfig) return catalog.facilities_config;
    return {
      ...catalog.facilities_config,
      hardware_debounce_sec:
        liveFacilitiesConfig.hardware_debounce_sec ?? catalog.facilities_config.hardware_debounce_sec,
      gps_accuracy_cutoff_m:
        liveFacilitiesConfig.gps_accuracy_cutoff_m ?? catalog.facilities_config.gps_accuracy_cutoff_m,
      girls_hostel_curfew:
        liveFacilitiesConfig.girls_hostel_curfew ?? catalog.facilities_config.girls_hostel_curfew,
      boys_hostel_curfew:
        liveFacilitiesConfig.boys_hostel_curfew ?? catalog.facilities_config.boys_hostel_curfew,
    };
  }, [catalog.facilities_config, liveFacilitiesConfig]);
  const [policies, setPolicies] = useState(INITIAL_POLICIES);
  const [approvals, setApprovals] = useState(INITIAL_APPROVAL_QUEUE);
  const [delegations, setDelegations] = useState(INITIAL_DELEGATIONS);
  const [circulars, setCirculars] = useState(INITIAL_CIRCULARS);
  const [topologyAlerts, setTopologyAlerts] = useState(INITIAL_TOPOLOGY_ALERTS);
  const [auditTrail, setAuditTrail] = useState(INITIAL_AUDIT_TRAIL);

  // Actionable Registers (Students, Faculty, Staff, Workers, Outpasses, Gates, Procurements, Cases)
  const [peopleData, setPeopleData] = useState(PEOPLE_REGISTER);
  const [outpasses, setOutpasses] = useState(OUTPASS_WATCH_LIST);
  const [gates, setGates] = useState(INITIAL_GATES);
  const [procurements, setProcurements] = useState(INITIAL_PROCUREMENTS);
  const [casesList, setCasesList] = useState(INITIAL_CASES);
  const [vpFlagStatus, setVpFlagStatus] = useState("PENDING");
  const [rolloverCompleted, setRolloverCompleted] = useState(false);

  // Operations, Map & Telemetry State
  const [campusLockdown, setCampusLockdown] = useState({
    active: false,
    scope: "Perimeter & Hostel H0201 Gates",
    blockedAttempts: 0,
  });
  const [telemetryUnlocked, setTelemetryUnlocked] = useState(false);
  const [telemetryReason, setTelemetryReason] = useState("");
  const [telemetryModalOpen, setTelemetryModalOpen] = useState(false);
  const [selectedDept, setSelectedDept] = useState(DEPARTMENTS_DATA[0]);
  const [selectedSlaStage, setSelectedSlaStage] = useState<any>(null);
  const [auditSearch, setAuditSearch] = useState("");

  // Overlays & Drawers
  const [dryRunPolicy, setDryRunPolicy] = useState<any>(null);
  const [retroactiveMode, setRetroactiveMode] = useState(false);
  const [stepUpContext, setStepUpContext] = useState<any>(null);
  const [stepUpCode, setStepUpCode] = useState("");
  const [stepUpConfirmText, setStepUpConfirmText] = useState("");
  const [stepUpPartnerVerified, setStepUpPartnerVerified] = useState(false);
  const [schemaDrawer, setSchemaDrawer] = useState<any>(null); // { mode: "CIRCULAR" | "WORK_ORDER" | "DELEGATE" | "LOCKDOWN", prefill?: any }
  const [schemaFormValues, setSchemaFormValues] = useState({ field1: "", field2: "", field3: "" });
  const [fieldDetail, setFieldDetail] = useState<any>(null);
  const [entityInspector, setEntityInspector] = useState<any>(null);
  const [apiDrawerOpen, setApiDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [harnessOpen, setHarnessOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; title: string; detail: string; tone: string }[]>([]);

  // Live hydration: when `live`, pull the real catalog-driven /api/principal/state
  // payload into the mock registers (single high-context call). INITIAL_* remain
  // the offline / read-only preview fallback.
  useEffect(() => {
    if (!live || !liveState) return;
    if (liveState.campus?.totalStudents != null) {
      setCatalog((prev) => ({ ...prev, academic_policy: { ...prev.academic_policy, total_regular_students: liveState.campus.totalStudents } }));
    }
    if (liveState.pendingApprovals?.length) setApprovals(liveState.pendingApprovals);
    if (liveState.activePolicies?.length) setPolicies(liveState.activePolicies);
    if (liveState.delegations?.length) setDelegations(liveState.delegations);
    if (liveState.auditTrail?.length) setAuditTrail(liveState.auditTrail);
    if (liveState.emergency?.lockdownActive != null) {
      setCampusLockdown((prev) => ({ ...prev, active: !!liveState.emergency.lockdownActive }));
    }
  }, [live, liveState]);

  const pushToast = (title: string, detail: string, tone: string = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, title, detail, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  };

  const recordAudit = (action: string, target: string, quorum: string = "Principal Executive") => {
    const entry = {
      id: `aud-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
      timestamp: new Date().toISOString().replace("T", " ").slice(0, 16),
      actor: (catalog.identity && catalog.identity.name) || "Principal",
      action,
      target,
      quorum,
    };
    setAuditTrail((prev) => [entry, ...prev]);
  };

  // Keyboard Shortcuts: Cmd+K -> Command Palette, F -> FocusMode Deck
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (
        e.key.toLowerCase() === "f" &&
        !["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName ?? "") as string)
      ) {
        e.preventDefault();
        setFocusIndex(0);
        setFocusModeOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Derived Live Eligibility Pulse
  const eligibilityPulse = useMemo(() => {
    const total = catalog.academic_policy.total_regular_students;
    // Zero-hardcoded: derive all figures from the catalog policy block so the
    // pulse always matches the live academic policy (eligible/condonation floors).
    const eligibleMin = catalog.academic_policy.eligible_min_pct;
    const condonationMin = catalog.academic_policy.condonation_min_pct;
    const eligible = Math.round((total * eligibleMin) / 100);
    const condonation = Math.round((total * condonationMin) / 100);
    const shift = condonationMin < 65 ? Math.round(((65 - condonationMin) / 100) * total) : 0;
    const detained = Math.max(0, total - eligible - (condonation + shift));
    return {
      total,
      eligible,
      condonation: condonation + shift,
      detained,
      eligiblePct: ((eligible / total) * 100).toFixed(1),
      condonationPct: (((condonation + shift) / total) * 100).toFixed(1),
      detainedPct: ((detained / total) * 100).toFixed(1),
    };
  }, [catalog.academic_policy]);

  // Context-Shifting Hero Banner
  const phaseBanner = useMemo(() => {
    const pendingCount = approvals.filter((a) => a.status === "PENDING").length;
    switch (catalog.academic_calendar_phase) {
      case "PRE_SEMESTER_TIMETABLE":
        return {
          badge: "PHASE: PRE-SEMESTER TIMETABLE & BoS LOCK",
          headline: "Verify 1-Week Timetable Readiness & Course Section Splits",
          subtext: `Active Regulation ${catalog.active_regulation_id} · All 6 departments finalizing CBCS course allocations before classwork commencement.`,
          tone: "amber",
          ctaLabel: "Review Council & BoS",
          targetWorkbench: "institution",
        };
      case "PRE_EXAM_WINDOW":
        return {
          badge: "PHASE: PRE-EXAM HALL TICKET & CAC CONDONATION WINDOW",
          headline: `${eligibilityPulse.condonation} Students in CAC Condonation Band (${catalog.academic_policy.condonation_min_pct}-${catalog.academic_policy.eligible_min_pct - 1}%) · Fee Rs. ${catalog.academic_policy.active_condonation_fee_inr}`,
          subtext: `Fortnightly CIE & attendance locks at 95.8% institute-wide · ${pendingCount} high-priority quorum & escalation items pending.`,
          tone: "amber",
          ctaLabel: "Launch Focus Triage (F)",
          targetWorkbench: "FOCUS",
        };
      case "RESULT_ANALYSIS":
        return {
          badge: "PHASE: END-SEMESTER RESULT ANALYSIS & R2 ARCHIVAL",
          headline: "Verify Exam Cell Result Analysis & 30-Day Casual Chat Purge",
          subtext: "OIE result sheets staged for CAC ratification. Official transcripts queued for 1-yr hot -> 8-yr cold Cloudflare R2 ledger.",
          tone: "emerald",
          ctaLabel: "Inspect 8-Yr Ledger",
          targetWorkbench: "governance",
        };
      default:
        return {
          badge: "PHASE: NORMAL ACADEMIC WEEKDAY · AUTOPILOT NOMINAL",
          headline: "Campus Operations, 9:40 AM Faculty Punch & Curfew Watches Steady",
          subtext: `Girls' Hostel curfew ${catalog.facilities_config.girls_hostel_curfew} · Boys' Hostel ${catalog.facilities_config.boys_hostel_curfew} · H0201 debounce ${effectiveFacilitiesConfig.hardware_debounce_sec}s.`,
          tone: "emerald",
          ctaLabel: "View Live Operations",
          targetWorkbench: "operations",
        };
    }
  }, [catalog, eligibilityPulse, approvals]);

  // Step-Up Quorum Execution
  const executeStepUpAction = () => {
    if (stepUpCode.trim().length < 4) {
      pushToast("Step-Up Required", "Enter a valid 6-digit TOTP / Passkey code.", "danger");
      return;
    }
    if (!stepUpContext) return;

    if (stepUpContext.type === "PUBLISH_POLICY") {
      const targetPol = policies.find((p) => p.id === stepUpContext.policyId);
      setPolicies((prev) =>
        prev.map((p) =>
          p.id === stepUpContext.policyId
            ? { ...p, status: "ACTIVE" } // version stays catalog-truthful; status is the publish signal
            : p
        )
      );
      setCatalog((prev) => ({
        ...prev,
        catalog_version: `v2026.11.30-rev${Math.floor(23 + Math.random() * 20)}`,
        active_regulation_id: targetPol?.id === "pol-jjr27-draft" ? "JJR27" : prev.active_regulation_id,
      }));
      recordAudit(
        "POLICY_PUBLISHED_QUORUM",
        `${targetPol?.title} (${retroactiveMode ? "Retroactive Override" : "Prospective"})`,
        "Principal + OIE"
      );
      setWinsFeed((prev) => [`Published ${targetPol?.title} with zero linter conflicts`, ...prev.slice(0, 3)]);
      pushToast("Policy Published & Catalog Invalidated", `${targetPol?.title} is now ACTIVE.`, "success");
    } else if (stepUpContext.type === "SIGN_APPROVAL") {
      setApprovals((prev) =>
        prev.map((a) => (a.id === stepUpContext.approvalId ? { ...a, status: "APPROVED", partner_signed: true } : a))
      );
      setStreakDays((s) => s + 1);
      recordAudit("QUORUM_SIGN_OFF", stepUpContext.title, `Principal + ${stepUpContext.quorumPartner || "OIE"}`);
      setWinsFeed((prev) => [`Quorum sign-off committed: ${stepUpContext.title}`, ...prev.slice(0, 3)]);
      pushToast("Quorum Sign-Off Committed", `${stepUpContext.title} executed via domain_outbox.`, "success");
    } else if (stepUpContext.type === "LIFT_DEBARRED") {
      setPeopleData((prev) => ({
        ...prev,
        students: prev.students.map((st) =>
          st.id === stepUpContext.studentId ? { ...st, status: "CONDONATION", flag: "CAC_QUORUM_RESTORED" } : st
        ),
      }));
      recordAudit("DEBARRED_STATUS_LIFTED", `Roll ${stepUpContext.studentId} restored to CONDONATION`, "Principal + OIE");
      pushToast("DEBARRED Status Lifted", `Roll ${stepUpContext.studentId} hall-ticket hold lifted via Quorum.`, "success");
    } else if (stepUpContext.type === "META_RULE_GUARD") {
      setCatalog((prev) => ({
        ...prev,
        governance_matrix: prev.governance_matrix.map((g) =>
          g.action_key === stepUpContext.actionKey
            ? { ...g, tier: g.tier === "step_up_quorum" ? "telegram_1click" : "step_up_quorum" }
            : g
        ),
      }));
      recordAudit(
        "GOVERNANCE_MATRIX_QUORUM_UPDATE",
        `${stepUpContext.ruleLabel} (Immutable Meta-Rule Verified)`,
        "Principal + Sysadmin (jadiakarshjadi1010@gmail.com)"
      );
      pushToast("Immutable Meta-Rule Verified", "Principal + Sysadmin co-signature logged to 8-yr WORM ledger.", "success");
    } else if (stepUpContext.type === "TOGGLE_LOCKDOWN") {
      const nextActive = stepUpContext.forceState !== undefined ? stepUpContext.forceState : !campusLockdown.active;
      const scopeLabel = stepUpContext.scope || "All Perimeter & Hostel H0201 Gates";
      setCampusLockdown({
        active: nextActive,
        scope: scopeLabel,
        blockedAttempts: nextActive ? 3 : 0,
      });
      setGates((prev) =>
        prev.map((g) => ({ ...g, mode: nextActive ? "LOCKED_DOWN" : g.id === "H0201-G4" ? "CURFEW" : "OPEN" }))
      );
      recordAudit(
        nextActive ? "CAMPUS_LOCKDOWN_INITIATED" : "CAMPUS_LOCKDOWN_LIFTED",
        scopeLabel,
        "Principal + Chief Warden"
      );
      pushToast(
        nextActive ? "Scoped Lockdown Activated" : "Campus Lockdown Lifted",
        nextActive ? `${scopeLabel} locked down; deadline_watches notified.` : "Normal gate schedules restored.",
        nextActive ? "danger" : "success"
      );
    } else if (stepUpContext.type === "EXECUTE_ROLLOVER") {
      setRolloverCompleted(true);
      recordAudit(
        "ANNUAL_ROLLOVER_EXECUTED",
        "Odd -> Even Semester Promotion + Graduated Batch -> ALUMNI_READONLY",
        "Principal + OIE"
      );
      pushToast("Annual Rollover Playbook Executed", "2,480 records transitioned atomically.", "success");
    }

    setStepUpContext(null);
    setStepUpCode("");
    setStepUpConfirmText("");
    setStepUpPartnerVerified(false);
  };

  const handleSchemaFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemaDrawer) return;
    if (schemaDrawer.mode === "CIRCULAR") {
      const newRef = `JNTUHCEJ/EXEC/2026-27/${Math.floor(89 + Math.random() * 50)}`;
      const newCirc = {
        id: `circ-${Date.now()}`,
        ref: newRef,
        title: schemaFormValues.field1 || "Executive Academic & Examination Directive",
        issued_by: "Principal (CAC Chair)",
        issued_at: new Date().toISOString().replace("T", " ").slice(0, 16),
        rag_chunks: 12,
        status: "ACTIVE",
        superseded_by: null,
      };
      setCirculars((prev) => [newCirc, ...prev]);
      recordAudit("OFFICIAL_CIRCULAR_ISSUED", `${newRef}: ${newCirc.title}`, "Principal + RAG Indexed");
      pushToast("Official Circular Published", `${newRef} broadcast to all feeds & indexed into pgvector.`, "success");
    } else if (schemaDrawer.mode === "WORK_ORDER") {
      const tkt = `TKT-${Math.floor(420 + Math.random() * 80)}: ${schemaFormValues.field1 || "Priority Campus Inspection"}`;
      setPeopleData((prev) => ({
        ...prev,
        workers: prev.workers.map((w) =>
          w.id === schemaDrawer.prefill?.workerId ? { ...w, active_ticket: tkt, sla_status: "DISPATCHED" } : w
        ),
      }));
      recordAudit("WORK_ORDER_DISPATCHED", `${tkt} -> ${schemaDrawer.prefill?.workerName}`, "Principal Executive");
      pushToast("Work Order Dispatched", `Assigned ${tkt} to ${schemaDrawer.prefill?.workerName}.`, "success");
    } else if (schemaDrawer.mode === "DELEGATE") {
      const newDel = {
        id: `del-${Date.now()}`,
        officer: schemaFormValues.field1 || "Dr. V. Padmaja (HOD EEE)",
        delegate: schemaFormValues.field2 || "Dr. S. Kumar (Professor, EEE)",
        reason: schemaFormValues.field3 || "University BOS / Academic Duty",
        window: "2026-12-01 -> 2026-12-05",
        sla_timeout_hours: 18,
        status: "ACTIVE",
      };
      setDelegations((prev) => [newDel, ...prev]);
      recordAudit("LEAVE_DELEGATE_CREATED", `${newDel.officer} -> ${newDel.delegate}`, "Principal");
      pushToast("Leave Delegate Activated", `SLA watches routed to ${newDel.delegate}.`, "success");
    } else if (schemaDrawer.mode === "SCOPED_LOCKDOWN") {
      const chosenScope = schemaFormValues.field1 || "Girls & Boys Hostel Perimeter Gates";
      setSchemaDrawer(null);
      setStepUpContext({
        type: "TOGGLE_LOCKDOWN",
        forceState: true,
        scope: chosenScope,
        title: `Initiate Scoped Lockdown: ${chosenScope}`,
        quorumPartner: "Chief Warden (Dr. M. Sailaja)",
        partnerSigned: true,
        warning: `Immediately locks H0201 terminals for ${chosenScope} and opens emergency deadline_watches.`,
      });
      return;
    }
    setSchemaDrawer(null);
    setSchemaFormValues({ field1: "", field2: "", field3: "" });
  };

  const handleRollbackPolicy = (pol: any) => {
    setPolicies((prev) =>
      prev.map((p) => (p.id === pol.id ? { ...p, status: "ARCHIVED", version: `${p.version} [ROLLED BACK]` } : p))
    );
    setCatalog((prev) => ({
      ...prev,
      active_regulation_id: "JJR23",
      catalog_version: `v2026.11.30-rollback-${Math.floor(10 + Math.random() * 89)}`,
    }));
    recordAudit("POLICY_1CLICK_ROLLBACK", `${pol.title} -> ${pol.rollback_pointer}`, "Principal Executive");
    pushToast("1-Click Rollback Complete", `Restored ${pol.rollback_pointer} & invalidated Redis cache.`, "warning");
  };

  const handleRecallCircular = (circ: any) => {
    setCirculars((prev) =>
      prev.map((c: any) =>
        c.id === circ.id ? { ...c, status: "SUPERSEDED", superseded_by: `${circ.ref}-CORRIGENDUM` } : c
      )
    );
    recordAudit("CIRCULAR_RECALL_CASCADE", `${circ.ref} -> Tombstoned ${circ.rag_chunks} RAG chunks`, "Principal Executive");
    pushToast("Circular Recall Cascade Executed", `${circ.rag_chunks} pgvector chunks tombstoned; chat cards stamped SUPERSEDED.`, "warning");
  };

  const handleUnlockTelemetry = () => {
    if (telemetryReason.trim().length < 8) {
      pushToast("Audit Reason Required", "Enter a specific emergency or audit reason (min 8 chars).", "danger");
      return;
    }
    setTelemetryUnlocked(true);
    setTelemetryModalOpen(false);
    recordAudit(
      "NOTED_EMERGENCY_TELEMETRY_ACCESS",
      `Reason: "${telemetryReason.trim()}" — Live H0201 & >30m GPS unlocked`,
      "Principal Audited Access (is_noted_audit=true)"
    );
    pushToast("Audited Telemetry Unlocked", "Immutable 'Noted' record written to audit_trail.", "warning");
  };

  // 7 High-Context Consolidated Workbenches
  const navItems = [
    { id: "command", label: "1. Command & Pulse", shortLabel: "Command", icon: Activity, badge: approvals.filter((a) => a.status === "PENDING").length },
    { id: "policies", label: "2. Policy & Rollover", shortLabel: "Policies", icon: Scale, badge: policies.filter((p) => p.status !== "ACTIVE" && p.status !== "ARCHIVED").length },
    { id: "approvals", label: "3. Quorum & Delegates", shortLabel: "Quorum", icon: ShieldCheck, badge: approvals.filter((a) => a.status === "PENDING").length },
    { id: "people", label: "4. People & Hierarchy", shortLabel: "People", icon: Users, badge: null },
    { id: "institution", label: "5. Council, Budget & HR", shortLabel: "Council", icon: BookOpen, badge: null },
    { id: "operations", label: "6. Audited Ops & Map", shortLabel: "Ops & Map", icon: MapPin, badge: campusLockdown.active ? "LOCK" : null },
    { id: "governance", label: "7. SLA, 8-Yr R2 & Audit", shortLabel: "Audit & R2", icon: Database, badge: topologyAlerts.filter((t) => !t.noted).length || null },
  ];

  // Theme Tokens
  const surfaceBg = darkMode ? "bg-[#09090B] text-zinc-100" : "bg-zinc-50 text-zinc-900";
  const cardBg = darkMode ? "bg-[#111114] border-zinc-800/90" : "bg-white border-zinc-200/90 shadow-xs";
  const subtleBg = darkMode ? "bg-zinc-900/75 border-zinc-800" : "bg-zinc-100/85 border-zinc-200";
  const mutedText = darkMode ? "text-zinc-400" : "text-zinc-500";


  const pendingFocusList = approvals.filter((a) => a.status === "PENDING");
  const currentFocusItem = pendingFocusList[focusIndex % Math.max(1, pendingFocusList.length)];

  return (
    <div className={`min-h-screen flex flex-col md:flex-row transition-colors ${surfaceBg}`}>
      {/* =====================================================================
          DESKTOP COLLAPSIBLE NAVIGATION RAIL
      ===================================================================== */}
      <aside
        className={`hidden md:flex flex-col border-r shrink-0 transition-all duration-200 ${
          sidebarCollapsed ? "w-20" : "w-68"
        } ${darkMode ? "bg-[#0C0C0F] border-zinc-800/90" : "bg-white border-zinc-200"}`}
      >
        <div className="p-4 border-b border-zinc-800/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
              CEJ
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold tracking-wider uppercase text-emerald-500">
                  JNTUHCEJ · Autonomous
                </div>
                <div className="text-sm font-semibold truncate">Principal Mission Control</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className={`p-1.5 rounded-md border ${
              darkMode ? "border-zinc-800 hover:bg-zinc-800 text-zinc-400" : "border-zinc-200 hover:bg-zinc-100 text-zinc-600"
            }`}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {!sidebarCollapsed && (
            <div className={`px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider ${mutedText}`}>
              7 Consolidated Workbenches
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeWorkbench === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveWorkbench(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all ${
                  active
                    ? darkMode
                      ? "bg-zinc-800/90 text-white border border-zinc-700/80"
                      : "bg-zinc-900 text-white"
                    : darkMode
                    ? "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                    : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? "text-emerald-400" : ""}`} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!sidebarCollapsed && item.badge !== null && (
                  <span
                    className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded-full font-semibold ${
                      item.badge === "LOCK"
                        ? "bg-rose-500/20 text-rose-400 border border-rose-500/40"
                        : active
                        ? "bg-emerald-500/20 text-emerald-300"
                        : darkMode
                        ? "bg-zinc-800 text-zinc-300"
                        : "bg-zinc-200 text-zinc-700"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-zinc-800/60 space-y-2">
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setApiDrawerOpen(true)}
              className={`w-full p-2.5 rounded-lg border text-left text-xs space-y-1 transition-colors ${subtleBg} hover:border-emerald-500/50`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-400">22 / 22 APIs Wired</span>
                <span className="font-mono text-[10px]">INSPECT</span>
              </div>
              <div className="font-mono text-[11px] truncate opacity-80">{catalog.catalog_version}</div>
            </button>
          )}
        </div>
      </aside>

      {/* =====================================================================
          MAIN WORKSPACE SHELL
      ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0 pb-24 md:pb-0">
        {/* Top Utility Header (Desktop + Phone Adaptive) */}
        <header
          className={`sticky top-0 z-30 border-b backdrop-blur-md px-3 sm:px-4 lg:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
            darkMode ? "bg-[#09090B]/95 border-zinc-800/90" : "bg-white/95 border-zinc-200"
          }`}
        >
          <div className="flex items-center justify-between sm:justify-start gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="md:hidden w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                CEJ
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xs:inline">Principal ·</span> CAC Chair
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <PressableGovernedPill
                darkMode={darkMode}
                onInspect={setFieldDetail}
                label="Reg"
                value={catalog.active_regulation_id}
                meta={{
                  lockReason: "Published Regulation requires Two-Person Quorum (Principal + OIE).",
                  steward: "OIE (Dr. K. Venkateswarlu)",
                  owner: "Principal (CAC Chair)",
                  custodian: "Sysadmin",
                  lineage: `${catalog.catalog_version} · Scope: B.Tech Regular`,
                  outboxEvent: "POLICY_PUBLISHED (SENT)",
                  nextAction: "Inspect in Policy Studio",
                }}
              />
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-mono font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Flame className="w-3.5 h-3.5" />
                {streakDays}d
              </span>
            </div>

            {catalog.llm_circuit_open && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/40">
                <AlertTriangle className="w-3.5 h-3.5" />
                LLM Circuit OPEN · KB Fallback
              </span>
            )}
            {campusLockdown.active && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/50 animate-pulse">
                <Siren className="w-3.5 h-3.5" />
                LOCKDOWN ({campusLockdown.blockedAttempts})
              </span>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => {
                setFocusIndex(0);
                setFocusModeOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-600/30 text-xs font-semibold shrink-0 min-h-[38px] sm:min-h-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Focus</span>
              <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-950 text-emerald-300">F</kbd>
            </button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg border text-xs shrink-0 min-h-[38px] sm:min-h-0 ${
                darkMode ? "bg-zinc-900 border-zinc-800 text-zinc-300" : "bg-zinc-100 border-zinc-200 text-zinc-700"
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Search</span>
              <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] font-mono rounded bg-zinc-800 text-zinc-300">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={() =>
                setStepUpContext({
                  type: "TOGGLE_LOCKDOWN",
                  title: campusLockdown.active ? "Lift Campus Perimeter Lockdown" : "Initiate Scoped Campus Lockdown",
                  quorumPartner: "Chief Warden (Dr. M. Sailaja)",
                  partnerSigned: true,
                  warning: "Requires Step-Up MFA + Two-Person Quorum. Overrides H0201 gate schedules immediately.",
                })
              }
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 sm:py-1.5 rounded-lg border text-xs font-semibold shrink-0 min-h-[38px] sm:min-h-0 ${
                campusLockdown.active
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-rose-500/15 text-rose-400 border-rose-500/40 hover:bg-rose-500/25"
              }`}
            >
              <Siren className="w-3.5 h-3.5" />
              <span>{campusLockdown.active ? "Lift Lock" : "Lockdown"}</span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className={`p-2 rounded-lg border shrink-0 min-h-[38px] min-w-[38px] flex items-center justify-center ${
                darkMode ? "bg-zinc-900 border-zinc-800 text-zinc-300" : "bg-white border-zinc-200 text-zinc-700"
              }`}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* ===================================================================
            WORKBENCH CONTENT CANVAS
        =================================================================== */}
        <main className="flex-1 p-3.5 sm:p-4 lg:p-6 max-w-[1440px] w-full mx-auto space-y-5 sm:space-y-6">
          {/* -----------------------------------------------------------------
              WORKBENCH 1: EXECUTIVE COMMAND & PULSE
          ----------------------------------------------------------------- */}
          {activeWorkbench === "command" && (
            <div className="space-y-6">
              {/* Context-Shifting Hero Banner */}
              <div className={`rounded-xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardBg}`}>
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold uppercase ${
                        phaseBanner.tone === "amber" ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                      }`}
                    >
                      {phaseBanner.badge}
                    </span>
                    <span className={`text-xs font-mono ${mutedText}`}>GET /api/principal/dashboard · Synchronization: LIVE</span>
                  </div>
                  <h1 className="text-lg sm:text-xl font-bold tracking-tight">{phaseBanner.headline}</h1>
                  <p className={`text-sm ${mutedText}`}>{phaseBanner.subtext}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setSchemaFormValues({ field1: "", field2: "", field3: "" });
                      setSchemaDrawer({ mode: "CIRCULAR" });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-100 text-xs font-semibold"
                  >
                    <FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />
                    Issue Circular
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSchemaFormValues({ field1: "Boys & Girls Hostel Perimeter Gates", field2: "", field3: "" });
                      setSchemaDrawer({ mode: "SCOPED_LOCKDOWN" });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold"
                  >
                    <Siren className="w-3.5 h-3.5" />
                    Scoped Lockdown
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (phaseBanner.targetWorkbench === "FOCUS") {
                        setFocusIndex(0);
                        setFocusModeOpen(true);
                      } else {
                        setActiveWorkbench(phaseBanner.targetWorkbench);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    <span>{phaseBanner.ctaLabel}</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 4-Card Hero KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>Campus Eligibility Pulse</span>
                    <span className="text-xs font-mono text-emerald-500">{eligibilityPulse.eligiblePct}% Safe</span>
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div className="text-2xl font-bold font-mono tabular-nums">
                      {eligibilityPulse.eligible.toLocaleString()}
                      <span className={`text-xs font-normal ml-1.5 ${mutedText}`}>/ {eligibilityPulse.total.toLocaleString()}</span>
                    </div>
                    <span className="text-xs font-mono text-amber-400">{eligibilityPulse.condonation} Condon.</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-zinc-800">
                    <div style={{ width: `${eligibilityPulse.eligiblePct}%` }} className="bg-emerald-500" />
                    <div style={{ width: `${eligibilityPulse.condonationPct}%` }} className="bg-amber-500" />
                    <div style={{ width: `${eligibilityPulse.detainedPct}%` }} className="bg-rose-500" />
                  </div>
                  <div className={`flex justify-between text-[11px] font-mono tabular-nums ${mutedText}`}>
                    <span>&gt;={catalog.academic_policy.eligible_min_pct}% Safe</span>
                    <span>{catalog.academic_policy.condonation_min_pct}-{catalog.academic_policy.eligible_min_pct - 1}% CAC</span>
                    <span className="text-rose-400">{eligibilityPulse.detained} Detained</span>
                  </div>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>Quorum & Policy Queue</span>
                    <ShieldAlert className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono tabular-nums">
                    {approvals.filter((a) => a.status === "PENDING").length}
                    <span className={`text-xs font-normal ml-2 ${mutedText}`}>awaiting sign-off</span>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-amber-400 font-medium">
                      {approvals.filter((a) => a.status === "PENDING" && a.requires_quorum).length} Two-Person Quorum
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveWorkbench("approvals")}
                      className="text-emerald-400 hover:underline font-medium inline-flex items-center gap-1"
                    >
                      Triage <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>Delegates & Outpass Watches</span>
                    <Clock className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="flex items-baseline gap-3">
                    <div className="text-2xl font-bold font-mono tabular-nums">
                      {delegations.filter((d) => d.status === "ACTIVE").length}
                      <span className={`text-xs font-normal ml-1 ${mutedText}`}>delegates</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-xs font-mono bg-amber-500/15 text-amber-400">
                      153 Outing Watches
                    </span>
                  </div>
                  <div className={`text-xs flex justify-between pt-1 ${mutedText}`}>
                    <span>1 SLA breach escalated</span>
                    <button
                      type="button"
                      onClick={() => setActiveWorkbench("operations")}
                      className="text-emerald-400 hover:underline font-medium"
                    >
                      Outpasses
                    </button>
                  </div>
                </div>

                <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}>Overall Class Satisfaction</span>
                    <Award className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="flex items-baseline justify-between">
                    <div className="text-2xl font-bold font-mono tabular-nums">
                      4.48 <span className={`text-xs font-normal ${mutedText}`}>/ 5.00</span>
                    </div>
                    <span className="text-xs font-mono text-emerald-400">95.8% CIE Locked</span>
                  </div>
                  <div className={`text-xs flex justify-between pt-1 ${mutedText}`}>
                    <span>Across 6 Autonomous Depts</span>
                    <button
                      type="button"
                      onClick={() => setActiveWorkbench("institution")}
                      className="text-emerald-400 hover:underline font-medium"
                    >
                      Dept Matrix
                    </button>
                  </div>
                </div>
              </div>

              {/* Main 3-Column Executive Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  {/* FocusZone */}
                  <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h2 className="text-base font-bold flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-emerald-400" />
                          Executive Focus Zone & Priority Decisions
                        </h2>
                        <p className={`text-xs ${mutedText}`}>
                          Press <kbd className="px-1.5 py-0.5 text-xs font-mono rounded bg-zinc-800 text-zinc-200">F</kbd> for distraction-free FocusMode deck
                        </p>
                      </div>
                      <span className={`text-xs font-mono ${mutedText}`}>GET /api/principal/attention</span>
                    </div>

                    <div className="space-y-3">
                      {approvals
                        .filter((a) => a.status === "PENDING")
                        .slice(0, 3)
                        .map((item) => (
                          <div
                            key={item.id}
                            className={`p-3.5 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subtleBg}`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
                                    item.overdue
                                      ? "bg-rose-500/20 text-rose-400"
                                      : item.requires_quorum
                                      ? "bg-amber-500/20 text-amber-400"
                                      : "bg-emerald-500/20 text-emerald-400"
                                  }`}
                                >
                                  {item.category}
                                </span>
                                <span className={`text-xs font-mono ${mutedText}`}>{item.department}</span>
                                <span className={`text-xs font-mono ${item.overdue ? "text-rose-400" : mutedText}`}>
                                  · SLA {item.sla_remaining}
                                </span>
                              </div>
                              <div className="text-sm font-semibold">{item.title}</div>
                              <p className={`text-xs ${mutedText}`}>{item.impact_summary}</p>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                              <button
                                type="button"
                                onClick={() => setEntityInspector({ kind: "Approval Decision", ...item })}
                                className={`px-2.5 py-1.5 rounded-md border text-xs font-medium ${
                                  darkMode ? "border-zinc-700 hover:bg-zinc-800 text-zinc-200" : "border-zinc-300 hover:bg-zinc-200 text-zinc-800"
                                }`}
                              >
                                Inspect
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setApprovals((prev) =>
                                    prev.map((a) => (a.id === item.id ? { ...a, status: "RETURNED" } : a))
                                  );
                                  recordAudit("DECISION_RETURNED", item.title, "Principal Executive");
                                  pushToast("Returned for Clarification", `${item.title} returned to ${item.submitted_by}.`, "warning");
                                }}
                                className="px-2.5 py-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold"
                              >
                                Return
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (item.requires_quorum) {
                                    setStepUpContext({
                                      type: "SIGN_APPROVAL",
                                      approvalId: item.id,
                                      title: item.title,
                                      quorumPartner: item.quorum_partner,
                                      partnerSigned: item.partner_signed,
                                      warning: `Two-Person Quorum required with ${item.quorum_partner}.`,
                                    });
                                  } else {
                                    setApprovals((prev) =>
                                      prev.map((a) => (a.id === item.id ? { ...a, status: "APPROVED" } : a))
                                    );
                                    setStreakDays((s) => s + 1);
                                    recordAudit("ESCALATION_RESOLVED", item.title, "Principal Executive");
                                    pushToast("Approved", `${item.title} resolved.`, "success");
                                  }
                                }}
                                className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                              >
                                {item.requires_quorum ? "Quorum Sign" : "Approve"}
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* VP Inbound Bridge + Strategic Scorecard & Win Feed */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <GitBranch className="w-4 h-4 text-amber-400" />
                          VpInboundCard & Chain Impact
                        </h3>
                        <span className={`text-[11px] font-mono ${mutedText}`}>/api/principal/inbound</span>
                      </div>
                      <div className={`p-3 rounded-lg border text-xs space-y-2 ${subtleBg}`}>
                        <div className="flex justify-between font-semibold">
                          <span>Vice Principal Flag #VP-19</span>
                          <span className={`font-mono ${vpFlagStatus === "RATIFIED" ? "text-emerald-400" : "text-amber-400"}`}>
                            {vpFlagStatus}
                          </span>
                        </div>
                        <p className={mutedText}>
                          14 NSS Republic Day athletes need CAC retroactive attendance ratification before hall tickets lock.
                        </p>
                        <div className="flex items-center justify-between pt-1 gap-2 flex-wrap">
                          <span className="font-mono text-[11px] text-emerald-400">Leverage: 1,420 students</span>
                          {vpFlagStatus === "PENDING" ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setVpFlagStatus("RETURNED_TO_VP");
                                  recordAudit("VP_FLAG_RETURNED", "VP Flag #VP-19 returned for NSS certificate annexure", "Principal");
                                  pushToast("Returned to Vice Principal", "Requested NSS camp certificate annexure.", "warning");
                                }}
                                className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-xs font-semibold"
                              >
                                Return
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setVpFlagStatus("RATIFIED");
                                  recordAudit("VP_FLAG_RATIFIED", "VP Flag #VP-19 Ratified — 14 NSS Hall Tickets Unlocked", "Principal + VP");
                                  pushToast("VP Flag Ratified", "14 NSS athletes' attendance ratified & hall tickets unlocked.", "success");
                                }}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                              >
                                Ratify & Unlock
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-emerald-400">Action Committed</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={`rounded-xl border p-4 space-y-3 ${cardBg}`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold flex items-center gap-2">
                          <TrendingUp className="w-4 h-4 text-emerald-400" />
                          Strategic Scorecard & Win Feed
                        </h3>
                        <span className={`text-[11px] font-mono ${mutedText}`}>/week-digest</span>
                      </div>
                      <div className="space-y-1.5 text-xs">
                        {winsFeed.map((win, idx) => (
                          <div key={idx} className={`p-2 rounded border flex items-start gap-2 ${subtleBg}`}>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{win}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Col: PresenceSplitPanel + SinceLastVisitCard */}
                <div className="space-y-6">
                  <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <h2 className="text-base font-bold">PresenceSplitPanel</h2>
                        <p className={`text-xs ${mutedText}`}>Inside vs. Outside campus & hostels</p>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/15 text-emerald-400">
                        H0201 SYNCED
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className={`p-3 rounded-lg border ${subtleBg}`}>
                        <div className={`text-xs ${mutedText}`}>Inside Campus</div>
                        <div className="text-2xl font-bold font-mono tabular-nums text-emerald-400">2,194</div>
                        <div className={`text-[11px] ${mutedText}`}>1,892 Hostellers · 302 Day</div>
                      </div>
                      <div className={`p-3 rounded-lg border ${subtleBg}`}>
                        <div className={`text-xs ${mutedText}`}>Approved Outing</div>
                        <div className="text-2xl font-bold font-mono tabular-nums text-amber-400">153</div>
                        <div className={`text-[11px] ${mutedText}`}>Curfew watches open</div>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-1">
                      {[
                        { label: "CSE & IT Blocks", inside: 912, total: 1040 },
                        { label: "ECE & EEE Blocks", inside: 788, total: 900 },
                        { label: "MECH & H&S Blocks", inside: 494, total: 540 },
                        { label: "Girls Hostels (G1/G2)", inside: 814, total: 840 },
                        { label: "Boys Hostels (B1/B2/B3)", inside: 1078, total: 1205 },
                      ].map((row) => {
                        const pct = Math.round((row.inside / row.total) * 100);
                        return (
                          <div key={row.label} className="space-y-1 text-xs">
                            <div className="flex justify-between font-mono tabular-nums">
                              <span className="font-sans font-medium">{row.label}</span>
                              <span>
                                {row.inside}/{row.total} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                              <div style={{ width: `${pct}%` }} className="h-full bg-emerald-500 rounded-full" />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* SinceLastVisitCard */}
                  <div className={`rounded-xl border p-4 space-y-2.5 ${cardBg}`}>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Since Last Visit (/catch-up)
                      </span>
                      <span className={`text-[11px] font-mono ${mutedText}`}>Last login: 09:15 AM</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className={`p-2 rounded border ${subtleBg}`}>
                        <div className="font-mono font-bold text-base text-emerald-400">+23</div>
                        <div className={`text-[10px] ${mutedText}`}>Auto-Unlocked</div>
                      </div>
                      <div className={`p-2 rounded border ${subtleBg}`}>
                        <div className="font-mono font-bold text-base text-amber-400">+2</div>
                        <div className={`text-[10px] ${mutedText}`}>Quorum Items</div>
                      </div>
                      <div className={`p-2 rounded border ${subtleBg}`}>
                        <div className="font-mono font-bold text-base">99.8%</div>
                        <div className={`text-[10px] ${mutedText}`}>SBI Sync</div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 2: POLICY STUDIO, ANNUAL ROLLOVER & CIRCULARS
          ----------------------------------------------------------------- */}
          {activeWorkbench === "policies" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Policy Studio, Annual Rollover & Circular Recall</h1>
                  <p className={`text-sm ${mutedText}`}>
                    Steward -&gt; Owner -&gt; Custodian Gatekeeping · Mandatory Linter + Dry-Run before activation
                  </p>
                </div>

                <div className={`inline-flex p-1 rounded-lg border ${subtleBg}`}>
                  {[
                    { id: "versions", label: "Versioned Policies" },
                    { id: "rollover", label: "1-Click Annual Rollover" },
                    { id: "matrix", label: "Governance Matrix & Circulars" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPolicySubTab(tab.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                        policySubTab === tab.id ? "bg-emerald-600 text-white" : `${mutedText} hover:text-zinc-200`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {policySubTab === "versions" && (
                <div className="space-y-4">
                  <div className="flex justify-between items-center flex-wrap gap-2">
                    <span className={`text-xs font-mono ${mutedText}`}>
                      POST /api/principal/policy/lint-and-dryrun · /publish-or-rollback
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const cloneId = `pol-jjr28-${Date.now().toString().slice(-3)}`;
                        setPolicies((prev) => [
                          {
                            ...prev[1],
                            id: cloneId,
                            title: "JJR28 Cloned Experimental Regulation Draft",
                            version: "v0.1-draft",
                            status: "DRAFT",
                            effective_from: "2028-08-01",
                            effective_to: "2032-07-31",
                            scope_filter: "program=B.Tech · cohorts=2028+",
                          },
                          ...prev,
                        ]);
                        pushToast("Regulation Cloned", "Created isolated DRAFT policy from JJR27.", "info");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Clone Regulation Draft
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    {policies.map((pol) => {
                      const hasLintFailure = pol.linter_checks.some((c) => !c.passed);
                      return (
                        <div key={pol.id} className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                                    pol.status === "ACTIVE"
                                      ? "bg-emerald-500/20 text-emerald-400"
                                      : pol.status === "DRY_RUN_VERIFIED"
                                      ? "bg-amber-500/20 text-amber-400"
                                      : pol.status === "ARCHIVED"
                                      ? "bg-zinc-700 text-zinc-300"
                                      : "bg-sky-500/20 text-sky-400"
                                  }`}
                                >
                                  {pol.status}
                                </span>
                                <span className={`text-xs font-mono ${mutedText}`}>{pol.domain}</span>
                                <span className={`text-xs font-mono ${mutedText}`}>· {pol.version}</span>
                                {hasLintFailure && (
                                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-rose-500/20 text-rose-400">
                                    LINTER BLOCKER DETECTED
                                  </span>
                                )}
                              </div>
                              <h3 className="text-base font-bold">{pol.title}</h3>
                              <p className={`text-xs ${mutedText}`}>{pol.summary}</p>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap shrink-0">
                              <button
                                type="button"
                                onClick={() => setDryRunPolicy(pol)}
                                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold ${
                                  darkMode ? "bg-zinc-900 border-zinc-700 hover:bg-zinc-800 text-zinc-100" : "bg-zinc-100 border-zinc-300 text-zinc-900"
                                }`}
                              >
                                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                                Inspect Linter & Dry-Run
                              </button>

                              {pol.status === "ACTIVE" && (
                                <button
                                  type="button"
                                  onClick={() => handleRollbackPolicy(pol)}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  1-Click Rollback ({pol.rollback_pointer})
                                </button>
                              )}
                            </div>
                          </div>

                          <div className={`pt-3 border-t border-zinc-800/60 flex flex-wrap gap-3 text-xs ${mutedText}`}>
                            <span>
                              <strong className="text-zinc-300">Steward:</strong> {pol.steward}
                            </span>
                            <span>·</span>
                            <span>
                              <strong className="text-zinc-300">Owner:</strong> {pol.owner}
                            </span>
                            <span>·</span>
                            <span className="font-mono">
                              Window: {pol.effective_from} -&gt; {pol.effective_to}
                            </span>
                            <span>·</span>
                            <span className="font-mono">Scope: {pol.scope_filter}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {policySubTab === "rollover" && (
                <div className={`rounded-xl border p-6 space-y-6 ${cardBg}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono bg-emerald-500/15 text-emerald-400">
                        POST /api/principal/rollover/execute
                      </span>
                      <h2 className="text-lg font-bold mt-1">1-Click Annual Semester & Alumni Rollover Wizard</h2>
                      <p className={`text-xs ${mutedText}`}>
                        Declarative lifecycle_playbooks state graph with subject_equivalency_maps & 30d chat retention
                      </p>
                    </div>
                    {rolloverCompleted ? (
                      <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        2026-27 Annual Rollover Committed
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setStepUpContext({
                            type: "EXECUTE_ROLLOVER",
                            title: "Execute Annual Rollover Playbook (2026-27)",
                            quorumPartner: "OIE (Dr. K. Venkateswarlu)",
                            partnerSigned: true,
                            warning:
                              "Promotes eligible cohorts, transitions graduated final-year batches to ALUMNI_READONLY, and archives old class chat groups.",
                          })
                        }
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        <KeyRound className="w-4 h-4" />
                        Sign & Execute Rollover (Step-Up Quorum)
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    {[
                      { step: "01 · PROMOTE COHORTS", rule: "Sem N -> Sem N+1", count: "1,812 Students", detail: "Credits & attendance cleared; binds new semester timetable & CIE sheets." },
                      { step: "02 · ALUMNI TRANSITION", rule: "Final Sem + 160 Cr -> ALUMNI_READONLY", count: "580 Graduating", detail: "Revokes gate/hostel write scopes; preserves 8-yr cold R2 transcript access." },
                      { step: "03 · DETAINED HOLD", rule: "Attendance <65% -> HOLD_COHORT", count: "88 Students", detail: "Stages subject_equivalency_maps bridge rules for readmission." },
                      { step: "04 · RETENTION & ARCHIVE", rule: "Chat Groups -> 30d Purge Timer", count: "42 Class Rooms", detail: "Pins official circular_cards to 8-yr R2; schedules casual chat R2 backup." },
                    ].map((node) => (
                      <div key={node.step} className={`p-4 rounded-xl border space-y-2 ${subtleBg}`}>
                        <div className="text-[11px] font-mono font-bold text-emerald-400">{node.step}</div>
                        <div className="text-sm font-bold font-mono">{node.rule}</div>
                        <div className="text-xl font-bold font-mono tabular-nums">{node.count}</div>
                        <p className={`text-xs ${mutedText}`}>{node.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {policySubTab === "matrix" && (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                  <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                    <div>
                      <h3 className="text-base font-bold flex items-center gap-2">
                        <Lock className="w-4 h-4 text-rose-400" />
                        Governance Matrix (Immutable Meta-Rule Protected)
                      </h3>
                      <p className={`text-xs ${mutedText}`}>
                        Changing any action tier ALWAYS enforces Principal + Sysadmin Step-Up Quorum.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      {catalog.governance_matrix.map((rule) => (
                        <div
                          key={rule.action_key}
                          className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subtleBg}`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold">{rule.label}</span>
                              {rule.immutable_meta_rule && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-400 border border-rose-500/40">
                                  IMMUTABLE META-RULE
                                </span>
                              )}
                            </div>
                            <p className={`text-xs ${mutedText}`}>{rule.description}</p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`px-2 py-1 rounded text-[11px] font-mono font-semibold ${
                                rule.tier === "step_up_quorum" ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                              }`}
                            >
                              {rule.tier}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setStepUpContext({
                                  type: "META_RULE_GUARD",
                                  actionKey: rule.action_key,
                                  ruleLabel: rule.label,
                                  quorumPartner: "SYSADMIN (jadiakarshjadi1010@gmail.com)",
                                  partnerSigned: false,
                                  warning:
                                    "IMMUTABLE META-RULE ENFORCED: Modifying governance_matrix requires Step-Up MFA + Two-Person Quorum (Principal + Sysadmin).",
                                })
                              }
                              className="px-2.5 py-1 rounded border border-rose-500/40 text-rose-400 hover:bg-rose-500/15 text-xs font-semibold"
                            >
                              Toggle Tier
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold">Official Circulars & Recall Cascade</h3>
                        <p className={`text-xs ${mutedText}`}>
                          Recalling sets tombstoned_at on pgvector RAG chunks & stamps SUPERSEDED
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSchemaFormValues({ field1: "", field2: "", field3: "" });
                          setSchemaDrawer({ mode: "CIRCULAR" });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Issue Circular
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {circulars.map((circ) => (
                        <div
                          key={circ.id}
                          className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subtleBg}`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold text-emerald-400">{circ.ref}</span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                  circ.status === "ACTIVE"
                                    ? "bg-emerald-500/20 text-emerald-400"
                                    : "bg-rose-500/20 text-rose-400"
                                }`}
                              >
                                {circ.status}
                              </span>
                            </div>
                            <div className="text-xs font-semibold">{circ.title}</div>
                            <p className={`text-[11px] ${mutedText}`}>
                              {circ.issued_by} · {circ.issued_at} · {circ.rag_chunks} RAG chunks
                            </p>
                          </div>

                          <div className="shrink-0">
                            {circ.status === "ACTIVE" ? (
                              <button
                                type="button"
                                onClick={() => handleRecallCircular(circ)}
                                className="px-2.5 py-1 rounded border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold"
                              >
                                Recall & Tombstone
                              </button>
                            ) : (
                              <span className="font-mono text-[11px] text-rose-400">{circ.superseded_by}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 3: QUORUM QUEUE & DELEGATIONS
          ----------------------------------------------------------------- */}
          {activeWorkbench === "approvals" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Quorum Queue, Escalations & Leave Delegations</h1>
                  <p className={`text-sm ${mutedText}`}>
                    POST /api/principal/quorum/sign · /api/principal/escalations · /api/principal/delegations
                  </p>
                </div>

                <div className={`inline-flex p-1 rounded-lg border flex-wrap ${subtleBg}`}>
                  {["ALL", "QUORUM", "ESCALATED", "OVERDUE"].map((flt) => (
                    <button
                      key={flt}
                      type="button"
                      onClick={() => setApprovalFilter(flt)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                        approvalFilter === flt ? "bg-emerald-600 text-white" : `${mutedText} hover:text-zinc-200`
                      }`}
                    >
                      {flt}
                    </button>
                  ))}
                </div>
              </div>

              {selectedApprovals.length > 0 && (
                <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-emerald-300">
                    {selectedApprovals.length} item(s) selected in InboxBatchBar
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedApprovals([])}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 text-xs font-semibold"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setApprovals((prev) =>
                          prev.map((a) =>
                            selectedApprovals.includes(a.id) && !a.requires_quorum ? { ...a, status: "APPROVED" } : a
                          )
                        );
                        recordAudit("BATCH_DECISIONS_APPROVED", `${selectedApprovals.length} non-quorum items`, "Principal");
                        pushToast("Batch Processed", "Non-quorum items approved; quorum items queued for Step-Up MFA.", "success");
                        setSelectedApprovals([]);
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      Batch Approve Eligible
                    </button>
                  </div>
                </div>
              )}

              <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                {approvals
                  .filter((item) => {
                    if (approvalFilter === "QUORUM") return item.requires_quorum;
                    if (approvalFilter === "ESCALATED") return item.escalated;
                    if (approvalFilter === "OVERDUE") return item.overdue;
                    return true;
                  })
                  .map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${subtleBg}`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selectedApprovals.includes(item.id)}
                          onChange={() =>
                            setSelectedApprovals((prev) =>
                              prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                            )
                          }
                          className="mt-1 rounded border-zinc-600 accent-emerald-500"
                        />
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                                item.overdue
                                  ? "bg-rose-500/20 text-rose-400"
                                  : item.requires_quorum
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-emerald-500/20 text-emerald-400"
                              }`}
                            >
                              {item.category}
                            </span>
                            <span className="text-xs font-mono text-zinc-400">{item.department}</span>
                            <span className={`text-xs font-mono ${item.overdue ? "text-rose-400" : mutedText}`}>
                              · SLA {item.sla_remaining}
                            </span>
                            {item.requires_quorum && (
                              <span className="text-[11px] font-mono text-amber-400">
                                · Partner: {item.quorum_partner} ({item.partner_signed ? "Signed" : "Awaiting"})
                              </span>
                            )}
                          </div>
                          <div className="text-sm font-bold">{item.title}</div>
                          <p className={`text-xs ${mutedText}`}>{item.impact_summary}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {item.status === "PENDING" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setApprovals((prev) =>
                                  prev.map((a) => (a.id === item.id ? { ...a, status: "RETURNED" } : a))
                                );
                                recordAudit("APPROVAL_RETURNED", item.title, "Principal Executive");
                                pushToast("Returned", `${item.title} returned for revision.`, "warning");
                              }}
                              className="px-3 py-2 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold"
                            >
                              Return
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (item.requires_quorum) {
                                  setStepUpContext({
                                    type: "SIGN_APPROVAL",
                                    approvalId: item.id,
                                    title: item.title,
                                    quorumPartner: item.quorum_partner,
                                    partnerSigned: item.partner_signed,
                                    warning: `Two-Person Quorum required with ${item.quorum_partner}.`,
                                  });
                                } else {
                                  setApprovals((prev) =>
                                    prev.map((a) => (a.id === item.id ? { ...a, status: "APPROVED" } : a))
                                  );
                                  recordAudit("ESCALATION_RESOLVED", item.title, "Principal Executive");
                                  pushToast("Approved", `${item.title} resolved.`, "success");
                                }
                              }}
                              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                            >
                              {item.requires_quorum ? "Co-Sign via Step-Up" : "Approve & Close"}
                            </button>
                          </>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              item.status === "RETURNED" ? "text-amber-400" : "text-emerald-400"
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" /> {item.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
              </div>

              {/* DelegationForm & DelegationHealth */}
              <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-emerald-400" />
                      Officer Leave Delegations & SLA Timeout Controller
                    </h2>
                    <p className={`text-xs ${mutedText}`}>
                      POST /api/principal/delegations · Auto-routes deadline_watches with expiry lock
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSchemaFormValues({ field1: "", field2: "", field3: "" });
                      setSchemaDrawer({ mode: "DELEGATE" });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nominate & Activate Delegate
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {delegations.map((del) => (
                    <div key={del.id} className={`p-4 rounded-xl border space-y-3 ${subtleBg}`}>
                      <div className="flex items-center justify-between">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold ${
                            del.status === "ACTIVE" ? "bg-emerald-500/20 text-emerald-400" : "bg-amber-500/20 text-amber-400"
                          }`}
                        >
                          {del.status}
                        </span>
                        <span className={`text-xs font-mono ${mutedText}`}>{del.window}</span>
                      </div>
                      <div>
                        <div className="text-sm font-bold">{del.officer}</div>
                        <div className="text-xs text-emerald-400 font-medium">-&gt; Delegate: {del.delegate}</div>
                        <div className={`text-xs mt-1 ${mutedText}`}>Reason: {del.reason}</div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60 gap-2">
                        <span className="text-xs font-mono">SLA Timeout: {del.sla_timeout_hours}h</span>
                        {del.status !== "ACTIVE" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDelegations((prev) =>
                                prev.map((d) => (d.id === del.id ? { ...d, status: "ACTIVE" } : d))
                              );
                              recordAudit("LEAVE_DELEGATE_ACTIVATED", `${del.officer} -> ${del.delegate}`, "Principal");
                              pushToast("Leave Delegate Activated", `SLA watches routed to ${del.delegate}.`, "success");
                            }}
                            className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                          >
                            1-Click Activate Delegate
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setDelegations((prev) =>
                                prev.map((d) => (d.id === del.id ? { ...d, status: "REVOKED" } : d))
                              );
                              recordAudit("LEAVE_DELEGATE_REVOKED", `${del.officer} -> ${del.delegate}`, "Principal");
                              pushToast("Delegate Revoked", `Direct SLA routing restored to ${del.officer}.`, "warning");
                            }}
                            className="px-2.5 py-1 rounded-md border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold"
                          >
                            Revoke Cover
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 4: COMPLETE PEOPLE REGISTER (STUDENTS, FACULTY, STAFF, WORKERS & HIERARCHY)
          ----------------------------------------------------------------- */}
          {activeWorkbench === "people" && (
            <div className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Campus People Register & Reporting Hierarchy</h1>
                  <p className={`text-sm ${mutedText}`}>
                    GET /api/principal/people-register · Actionable Registers for Students, Faculty, Admin Staff & Workers
                  </p>
                </div>

                <div className={`inline-flex p-1 rounded-lg border flex-wrap ${subtleBg}`}>
                  {[
                    { id: "students", label: "Students (2,480)" },
                    { id: "faculty", label: "Faculty (9:40 AM)" },
                    { id: "staff", label: "Admin Staff (4 Desks)" },
                    { id: "workers", label: "Workers & Estate" },
                    { id: "hierarchy", label: "Reporting Hierarchy" },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPeopleSubTab(tab.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                        peopleSubTab === tab.id ? "bg-emerald-600 text-white" : `${mutedText} hover:text-zinc-200`
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {peopleSubTab !== "hierarchy" ? (
                <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-sm font-bold capitalize">
                      {peopleSubTab} Directory — Direct Executive Controls Enabled
                    </div>
                    <input
                      type="text"
                      value={peopleSearch}
                      onChange={(e) => setPeopleSearch(e.target.value)}
                      placeholder={`Search ${peopleSubTab} by ID, name, dept, or unit...`}
                      className={`px-3 py-1.5 rounded-lg border text-xs w-full sm:w-72 ${
                        darkMode ? "bg-zinc-900 border-zinc-700 text-zinc-100" : "bg-white border-zinc-300 text-zinc-900"
                      }`}
                    />
                  </div>

                  {peopleSubTab === "students" && (
                    <>
                      {/* Mobile Card View (< 640px) */}
                      <div className="sm:hidden space-y-3">
                        {peopleData.students
                          .filter((s) => JSON.stringify(s).toLowerCase().includes(peopleSearch.toLowerCase()))
                          .map((s) => (
                            <div key={s.id} className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${subtleBg}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono font-bold text-emerald-400">{s.id}</span>
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                                    s.status === "ELIGIBLE"
                                      ? "bg-emerald-500/20 text-emerald-400"
                                      : s.status === "CONDONATION"
                                      ? "bg-amber-500/20 text-amber-400"
                                      : "bg-rose-500/20 text-rose-400"
                                  }`}
                                >
                                  {s.status}
                                </span>
                              </div>
                              <div className="font-bold text-sm">{s.name}</div>
                              <div className={`flex flex-wrap gap-x-3 gap-y-1 font-mono ${mutedText}`}>
                                <span>{s.dept} · {s.year}</span>
                                <span>Att: {s.attendance}%</span>
                                <span>Dues: Rs. {s.dues}</span>
                              </div>
                              <div className="flex items-center gap-2 pt-1 flex-wrap">
                                {s.status === "DEBARRED" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStepUpContext({
                                        type: "LIFT_DEBARRED",
                                        studentId: s.id,
                                        title: `Lift DEBARRED Status — ${s.name} (${s.id})`,
                                        quorumPartner: "OIE (Dr. K. Venkateswarlu)",
                                        partnerSigned: true,
                                        warning: "Modifying DEBARRED status requires Step-Up MFA + Two-Person Quorum (Principal + OIE).",
                                      })
                                    }
                                    className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                                  >
                                    Lift Debarred (Quorum)
                                  </button>
                                )}
                                {s.status === "CONDONATION" && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPeopleData((prev) => ({
                                        ...prev,
                                        students: prev.students.map((st) =>
                                          st.id === s.id ? { ...st, status: "ELIGIBLE", attendance: 75.2 } : st
                                        ),
                                      }));
                                      recordAudit("CAC_MEDICAL_CONDONATION_GRANTED", `Roll ${s.id} (${s.name})`, "Principal CAC Chair");
                                      pushToast("Condonation Granted", `${s.name} (${s.id}) Hall Ticket unlocked.`, "success");
                                    }}
                                    className="px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                                  >
                                    Grant CAC Condonation
                                  </button>
                                )}
                                {s.dues > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPeopleData((prev) => ({
                                        ...prev,
                                        students: prev.students.map((st) =>
                                          st.id === s.id ? { ...st, dues: 0, status: st.attendance >= 75 ? "ELIGIBLE" : st.status } : st
                                        ),
                                      }));
                                      recordAudit("EXECUTIVE_DUES_WAIVER_SYNC", `Roll ${s.id} dues gate cleared`, "Principal");
                                      pushToast("Dues Gate Cleared", `Hall ticket dues hold lifted for ${s.id}.`, "success");
                                    }}
                                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                                  >
                                    Clear Dues Gate
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setEntityInspector({ kind: "Student Record", title: `${s.name} (${s.id})`, ...s })}
                                  className="px-3 py-2 rounded-lg border border-zinc-700 text-xs font-semibold"
                                >
                                  Dossier
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>

                      {/* Desktop/Tablet Table View (>= 640px) */}
                      <div className="hidden sm:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-zinc-800 text-zinc-400">
                              <th className="py-2.5 px-3">Roll Number</th>
                              <th className="py-2.5 px-3">Student Name</th>
                              <th className="py-2.5 px-3">Dept / Year</th>
                              <th className="py-2.5 px-3">Attendance %</th>
                              <th className="py-2.5 px-3">Dues (INR)</th>
                              <th className="py-2.5 px-3">Hall Ticket Gate</th>
                              <th className="py-2.5 px-3 text-right">Executive Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/50">
                            {peopleData.students
                              .filter((s) => JSON.stringify(s).toLowerCase().includes(peopleSearch.toLowerCase()))
                              .map((s) => (
                                <tr key={s.id} className="hover:bg-zinc-800/40">
                                  <td className="py-3 px-3 font-mono font-bold text-emerald-400">{s.id}</td>
                                  <td className="py-3 px-3 font-semibold">{s.name}</td>
                                  <td className="py-3 px-3 font-mono">{s.dept} · {s.year}</td>
                                  <td className="py-3 px-3 font-mono">{s.attendance}%</td>
                                  <td className="py-3 px-3 font-mono">Rs. {s.dues}</td>
                                  <td className="py-3 px-3">
                                    <span
                                      className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                                        s.status === "ELIGIBLE"
                                          ? "bg-emerald-500/20 text-emerald-400"
                                          : s.status === "CONDONATION"
                                          ? "bg-amber-500/20 text-amber-400"
                                          : "bg-rose-500/20 text-rose-400"
                                      }`}
                                    >
                                      {s.status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-3 text-right">
                                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                      {s.status === "DEBARRED" && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setStepUpContext({
                                              type: "LIFT_DEBARRED",
                                              studentId: s.id,
                                              title: `Lift DEBARRED Status — ${s.name} (${s.id})`,
                                              quorumPartner: "OIE (Dr. K. Venkateswarlu)",
                                              partnerSigned: true,
                                              warning: "Modifying DEBARRED status requires Step-Up MFA + Two-Person Quorum (Principal + OIE).",
                                            })
                                          }
                                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold"
                                        >
                                          Lift Debarred (Quorum)
                                        </button>
                                      )}
                                      {s.status === "CONDONATION" && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPeopleData((prev) => ({
                                              ...prev,
                                              students: prev.students.map((st) =>
                                                st.id === s.id ? { ...st, status: "ELIGIBLE", attendance: 75.2 } : st
                                              ),
                                            }));
                                            recordAudit("CAC_MEDICAL_CONDONATION_GRANTED", `Roll ${s.id} (${s.name})`, "Principal CAC Chair");
                                            pushToast("Condonation Granted", `${s.name} (${s.id}) Hall Ticket unlocked.`, "success");
                                          }}
                                          className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold"
                                        >
                                          Grant CAC Condonation
                                        </button>
                                      )}
                                      {s.dues > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setPeopleData((prev) => ({
                                              ...prev,
                                              students: prev.students.map((st) =>
                                                st.id === s.id ? { ...st, dues: 0, status: st.attendance >= 75 ? "ELIGIBLE" : st.status } : st
                                              ),
                                            }));
                                            recordAudit("EXECUTIVE_DUES_WAIVER_SYNC", `Roll ${s.id} dues gate cleared`, "Principal");
                                            pushToast("Dues Gate Cleared", `Hall ticket dues hold lifted for ${s.id}.`, "success");
                                          }}
                                          className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                        >
                                          Clear Dues Gate
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setEntityInspector({ kind: "Student Record", title: `${s.name} (${s.id})`, ...s })}
                                        className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-[11px] font-semibold"
                                      >
                                        Dossier
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {peopleSubTab === "faculty" && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-800 text-zinc-400">
                            <th className="py-2.5 px-3">Faculty ID</th>
                            <th className="py-2.5 px-3">Name & Dept</th>
                            <th className="py-2.5 px-3">9:40 AM Punch</th>
                            <th className="py-2.5 px-3">CIE Lock Status</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-3 text-right">Executive Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/50">
                          {peopleData.faculty
                            .filter((f) => JSON.stringify(f).toLowerCase().includes(peopleSearch.toLowerCase()))
                            .map((f) => (
                              <tr key={f.id} className="hover:bg-zinc-800/40">
                                <td className="py-3 px-3 font-mono text-emerald-400">{f.id}</td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold">{f.name}</div>
                                  <div className={`text-[11px] ${mutedText}`}>{f.dept} · {f.role}</div>
                                </td>
                                <td className="py-3 px-3 font-mono">{f.punch_940}</td>
                                <td className="py-3 px-3 font-mono">{f.cie_lock}</td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                                      f.leave_status.includes("Late")
                                        ? "bg-amber-500/20 text-amber-400"
                                        : "bg-emerald-500/20 text-emerald-400"
                                    }`}
                                  >
                                    {f.leave_status}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                    {f.cie_lock.startsWith("LOCKED") ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPeopleData((prev) => ({
                                            ...prev,
                                            faculty: prev.faculty.map((fac) =>
                                              fac.id === f.id ? { ...fac, cie_lock: "AMENDMENT_WINDOW_OPEN" } : fac
                                            ),
                                          }));
                                          recordAudit("POST_LOCK_AMENDMENT_UNLOCKED", `${f.name} (${f.dept})`, "Principal");
                                          pushToast("Amendment Window Opened", `${f.name} can now emit ATTENDANCE_LOCKED (AMENDMENT).`, "info");
                                        }}
                                        className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/15 text-amber-300 text-[11px] font-semibold"
                                      >
                                        Unlock Amendment
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPeopleData((prev) => ({
                                            ...prev,
                                            faculty: prev.faculty.map((fac) =>
                                              fac.id === f.id ? { ...fac, cie_lock: "LOCKED (100%)" } : fac
                                            ),
                                          }));
                                          recordAudit("FACULTY_CIE_LOCK_ENFORCED", `${f.name} (${f.dept})`, "Principal");
                                          pushToast("CIE Lock Completed", `${f.name} register locked & synced to OIE.`, "success");
                                        }}
                                        className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                      >
                                        Enforce Lock
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        recordAudit("FACULTY_DIRECTIVE_SENT", `Advisory sent to ${f.name} (${f.id})`, "Principal");
                                        pushToast("Executive Directive Sent", `Dispatched via @cej_server_bot to ${f.name}.`, "info");
                                      }}
                                      className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-[11px] font-semibold"
                                    >
                                      Send Directive
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {peopleSubTab === "staff" && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-800 text-zinc-400">
                            <th className="py-2.5 px-3">Staff ID</th>
                            <th className="py-2.5 px-3">Name & Desk</th>
                            <th className="py-2.5 px-3">Punch</th>
                            <th className="py-2.5 px-3">Pending Queue</th>
                            <th className="py-2.5 px-3">Desk Status</th>
                            <th className="py-2.5 px-3 text-right">Executive Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/50">
                          {peopleData.staff
                            .filter((st) => JSON.stringify(st).toLowerCase().includes(peopleSearch.toLowerCase()))
                            .map((st) => (
                              <tr key={st.id} className="hover:bg-zinc-800/40">
                                <td className="py-3 px-3 font-mono text-emerald-400">{st.id}</td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold">{st.name}</div>
                                  <div className={`text-[11px] ${mutedText}`}>{st.desk}</div>
                                </td>
                                <td className="py-3 px-3 font-mono">{st.punch}</td>
                                <td className="py-3 px-3 font-mono">{st.pending_items} items ({st.sla_avg})</td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                                      st.status === "OVERLOADED"
                                        ? "bg-amber-500/20 text-amber-400"
                                        : "bg-emerald-500/20 text-emerald-400"
                                    }`}
                                  >
                                    {st.status}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    {st.pending_items > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPeopleData((prev) => ({
                                            ...prev,
                                            staff: prev.staff.map((row) =>
                                              row.id === st.id ? { ...row, pending_items: 0, status: "ACTIVE" } : row
                                            ),
                                          }));
                                          recordAudit("DESK_QUEUE_CLEARED", `${st.desk} (${st.name}) batch verified`, "Principal");
                                          pushToast("Counter Queue Cleared", `All escalated receipts at ${st.desk} verified.`, "success");
                                        }}
                                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                      >
                                        Clear Escalated Queue
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setEntityInspector({ kind: "Administrative Staff", title: `${st.name} (${st.desk})`, ...st })}
                                      className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-[11px] font-semibold"
                                    >
                                      Inspect
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {peopleSubTab === "workers" && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-zinc-800 text-zinc-400">
                            <th className="py-2.5 px-3">Worker ID</th>
                            <th className="py-2.5 px-3">Name & Unit</th>
                            <th className="py-2.5 px-3">Active Work Order</th>
                            <th className="py-2.5 px-3">SLA Status</th>
                            <th className="py-2.5 px-3 text-right">Executive Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/50">
                          {peopleData.workers
                            .filter((w) => JSON.stringify(w).toLowerCase().includes(peopleSearch.toLowerCase()))
                            .map((w) => (
                              <tr key={w.id} className="hover:bg-zinc-800/40">
                                <td className="py-3 px-3 font-mono text-emerald-400">{w.id}</td>
                                <td className="py-3 px-3">
                                  <div className="font-semibold">{w.name}</div>
                                  <div className={`text-[11px] ${mutedText}`}>{w.unit} · {w.shift}</div>
                                </td>
                                <td className="py-3 px-3 font-mono">{w.active_ticket}</td>
                                <td className="py-3 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                                      w.sla_status === "PENDING_PROOF"
                                        ? "bg-amber-500/20 text-amber-400"
                                        : "bg-emerald-500/20 text-emerald-400"
                                    }`}
                                  >
                                    {w.sla_status}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                    {w.sla_status === "PENDING_PROOF" && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPeopleData((prev) => ({
                                            ...prev,
                                            workers: prev.workers.map((row) =>
                                              row.id === w.id ? { ...row, sla_status: "VERIFIED_CLOSED", active_ticket: "Completed" } : row
                                            ),
                                          }));
                                          recordAudit("WORK_ORDER_PROOF_VERIFIED", `${w.active_ticket} (${w.name})`, "Principal / EMO");
                                          pushToast("Photo Proof Verified", `${w.active_ticket} closed & SLA watch cleared.`, "success");
                                        }}
                                        className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                      >
                                        Verify Proof & Close
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSchemaFormValues({ field1: "", field2: "", field3: "" });
                                        setSchemaDrawer({ mode: "WORK_ORDER", prefill: { workerId: w.id, workerName: w.name } });
                                      }}
                                      className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-[11px] font-semibold"
                                    >
                                      Dispatch Task
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                /* Reactive Institutional Assignment & Reporting Hierarchy Tree */
                <div className={`rounded-xl border p-6 space-y-5 ${cardBg}`}>
                  <div>
                    <h2 className="text-base font-bold">Institutional Matrix Governance & Reporting Hierarchy</h2>
                    <p className={`text-xs ${mutedText}`}>
                      JNTUH University Oversight -&gt; Principal (CAC Chair) -&gt; Academic, Exam, Hostel, Office & Custodian Lines
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-center space-y-1">
                    <div className="text-[11px] font-mono text-emerald-400 uppercase">Executive & Academic Head</div>
                    <div className="text-base font-bold">PRINCIPAL · CAC CHAIR & DATA OWNER</div>
                    <div className={`text-xs ${mutedText}`}>Reports to Vice Chancellor, Registrar & Executive Council (JNTUH)</div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
                    {[
                      {
                        branch: "Academic & Quality Line",
                        lead: "Vice Principal & 6 HODs",
                        members: ["142 Teaching Faculty", "Faculty Advisors / Proctors", "BoS & IQAC Coordinators", "2,480 Regular Students"],
                      },
                      {
                        branch: "Examinations & Evaluation",
                        lead: "OIE / Controller of Exams",
                        members: ["Exam Cell Superintendents", "Spot Valuation Scrutinizers", "SBI Collect / Fee Sync Desk", "RC / RV & Transcript Cell"],
                      },
                      {
                        branch: "Residential & Campus Ops",
                        lead: "Chief Warden & EMO",
                        members: ["5 Deputy Wardens & Hostel Mgr", "Mess Incharge & Caretakers", "94 Estate & Security Workers", "H0201 Gate Operators"],
                      },
                      {
                        branch: "Administration & Custodian",
                        lead: "Admin Steward & SysAdmin",
                        members: ["68 Counter Staff (4 Desks)", "Anti-Ragging & ICC Committees", "SysAdmin (Custodian Meta-Rule)", "Parents, Guardians & Alumni"],
                      },
                    ].map((col) => (
                      <div key={col.branch} className={`p-4 rounded-xl border space-y-2.5 ${subtleBg}`}>
                        <div className="text-[11px] font-mono text-emerald-400 font-bold">{col.branch}</div>
                        <div className="text-sm font-bold">{col.lead}</div>
                        <ul className={`space-y-1.5 pt-1 border-t border-zinc-800 ${mutedText}`}>
                          {col.members.map((m) => (
                            <li key={m} className="flex items-center gap-1.5">
                              <ChevronRight className="w-3 h-3 text-emerald-500 shrink-0" />
                              <span>{m}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 5: ACADEMIC COUNCIL, BoS, BUDGET & HR
          ----------------------------------------------------------------- */}
          {activeWorkbench === "institution" && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-bold">Academic Council, BoS, Budget & Institutional Quality</h1>
                <p className={`text-sm ${mutedText}`}>
                  GET /api/principal/academic-council · /api/principal/budget-and-grants · Statutory CAC & IQAC Oversight
                </p>
              </div>

              <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">Department Health Matrix (Click Row to Drill Down)</h2>
                  <span className={`text-xs font-mono ${mutedText}`}>6 Autonomous Departments</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className={`border-b ${darkMode ? "border-zinc-800 text-zinc-400" : "border-zinc-200 text-zinc-500"}`}>
                        <th className="py-2.5 px-3 font-semibold">Dept</th>
                        <th className="py-2.5 px-3 font-semibold">HOD</th>
                        <th className="py-2.5 px-3 font-semibold">Students</th>
                        <th className="py-2.5 px-3 font-semibold">Avg Attendance</th>
                        <th className="py-2.5 px-3 font-semibold">CIE & Att. Locks</th>
                        <th className="py-2.5 px-3 font-semibold">Class Satisfaction</th>
                        <th className="py-2.5 px-3 font-semibold">BoS / JJR27 Status</th>
                        <th className="py-2.5 px-3 font-semibold">R&D Grants</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/50">
                      {DEPARTMENTS_DATA.map((dept) => (
                        <tr
                          key={dept.code}
                          onClick={() => setSelectedDept(dept)}
                          className={`cursor-pointer transition-colors ${
                            selectedDept.code === dept.code
                              ? darkMode
                                ? "bg-emerald-950/25"
                                : "bg-emerald-50"
                              : darkMode
                              ? "hover:bg-zinc-900/80"
                              : "hover:bg-zinc-100"
                          }`}
                        >
                          <td className="py-3 px-3 font-bold font-mono">{dept.code}</td>
                          <td className="py-3 px-3 font-medium">{dept.hod}</td>
                          <td className="py-3 px-3 font-mono tabular-nums">{dept.students}</td>
                          <td className="py-3 px-3 font-mono tabular-nums text-emerald-400">{dept.attendance_avg}%</td>
                          <td className="py-3 px-3 font-mono tabular-nums">{dept.cie_lock_pct}%</td>
                          <td className="py-3 px-3 font-mono tabular-nums">{dept.satisfaction} / 5.0</td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[11px] ${
                                dept.bos_status.includes("Mapped") || dept.bos_status.includes("Ready")
                                  ? "bg-emerald-500/15 text-emerald-400"
                                  : "bg-amber-500/15 text-amber-400"
                              }`}
                            >
                              {dept.bos_status}
                            </span>
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums">{dept.grants_inr}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-emerald-400">SELECTED DEPT BRIEF</span>
                    <span className="font-mono font-bold text-sm">{selectedDept.code}</span>
                  </div>
                  <h3 className="text-base font-bold">{selectedDept.name}</h3>
                  <p className={`text-xs ${mutedText}`}>
                    Headed by {selectedDept.hod} · Budget Utilization at {selectedDept.budget_used_pct}%
                  </p>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div style={{ width: `${selectedDept.budget_used_pct}%` }} className="h-full bg-emerald-500 rounded-full" />
                  </div>
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        recordAudit("BOS_SYLLABUS_RATIFIED", `${selectedDept.code} JJR27 BoS Curriculum Ratified`, "Principal CAC Chair");
                        pushToast("BoS Syllabus Ratified", `${selectedDept.code} curriculum ratified by CAC Chair.`, "success");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                    >
                      Ratify BoS Syllabus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        recordAudit("IQAC_AUDIT_DIRECTIVE", `Fortnightly CIE audit requested for ${selectedDept.code}`, "Principal");
                        pushToast("Audit Directive Sent", `Dispatched IQAC audit checklist to ${selectedDept.hod}.`, "info");
                      }}
                      className="px-3 py-1.5 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-semibold"
                    >
                      Issue Audit Directive
                    </button>
                  </div>
                </div>

                <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                    Procurement & R&D Grant Sanctions
                  </h3>
                  <div className="space-y-2 text-xs">
                    {procurements.map((prc) => (
                      <div key={prc.id} className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${subtleBg}`}>
                        <div>
                          <div className="font-semibold">{prc.title}</div>
                          <div className={mutedText}>{prc.dept} · {prc.amount} ({prc.source})</div>
                        </div>
                        {prc.status === "PENDING" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setProcurements((prev) =>
                                prev.map((p) => (p.id === prc.id ? { ...p, status: "SANCTIONED" } : p))
                              );
                              recordAudit("PROCUREMENT_SANCTIONED", `${prc.id}: ${prc.title} (${prc.amount})`, "Principal Finance");
                              pushToast("Procurement Sanctioned", `${prc.amount} sanctioned for ${prc.dept}.`, "success");
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0"
                          >
                            Sanction
                          </button>
                        ) : (
                          <span className="font-mono text-emerald-400 font-bold shrink-0">SANCTIONED</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-amber-400" />
                    Institutional Statutory Cases & ICC
                  </h3>
                  <div className="space-y-2 text-xs">
                    {casesList.map((cs) => (
                      <div key={cs.id} className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${subtleBg}`}>
                        <div>
                          <div className="font-semibold">{cs.title}</div>
                          <div className={mutedText}>{cs.channel} · SLA {cs.sla}</div>
                        </div>
                        {cs.status === "OPEN" ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCasesList((prev) =>
                                prev.map((c) => (c.id === cs.id ? { ...c, status: "CLOSED" } : c))
                              );
                              recordAudit("STATUTORY_CASE_RESOLVED", `${cs.id}: ${cs.title}`, "Principal");
                              pushToast("Case Resolved", `${cs.id} closed in 8-yr statutory ledger.`, "success");
                            }}
                            className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0"
                          >
                            Resolve
                          </button>
                        ) : (
                          <span className="font-mono text-emerald-400 font-bold shrink-0">CLOSED</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 6: AUDITED CAMPUS OPERATIONS, LOCKDOWNS & MAP
          ----------------------------------------------------------------- */}
          {activeWorkbench === "operations" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">Audited Campus Operations, Lockdowns & Gate Telemetry</h1>
                  <p className={`text-sm ${mutedText}`}>
                    POST /api/principal/emergency · /api/principal/telemetry/audit-access · Static Map Default
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setSchemaFormValues({ field1: "Boys & Girls Hostel Perimeter Gates", field2: "", field3: "" });
                      setSchemaDrawer({ mode: "SCOPED_LOCKDOWN" });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold"
                  >
                    <Siren className="w-3.5 h-3.5" />
                    Configure Scoped Lockdown
                  </button>
                  {!telemetryUnlocked ? (
                    <button
                      type="button"
                      onClick={() => setTelemetryModalOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Unlock Audited Live Telemetry (Noted)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setTelemetryUnlocked(false);
                        pushToast("Telemetry Locked", "Reverted campus map to static wayfinding mode.", "info");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-700 hover:bg-zinc-800 text-xs font-semibold"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      Lock Live Telemetry Overlay
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className={`lg:col-span-2 rounded-xl border p-5 space-y-4 ${cardBg}`}>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h2 className="text-base font-bold">Campus Digital Twin & H0201 Gate Terminals</h2>
                      <p className={`text-xs ${mutedText}`}>
                        {telemetryUnlocked
                          ? `AUDITED LIVE OVERLAY ACTIVE (Reason: "${telemetryReason}")`
                          : "Static Wayfinding Mode (Privacy-by-Design Default — Zero Live GPS Exposed)"}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded font-mono text-xs font-bold ${
                        telemetryUnlocked ? "bg-amber-500/20 text-amber-400" : "bg-emerald-500/20 text-emerald-400"
                      }`}
                    >
                      {telemetryUnlocked ? "NOTED AUDIT LIVE" : "STATIC WAYFINDING"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {[
                      {
                        block: "Main Gate · H0201 #G1",
                        staticInfo: "North Perimeter Entry & Visitor Desk",
                        liveTelemetry: "ONLINE · 412 scans/hr · 0 unmatched",
                        status: "OK",
                      },
                      {
                        block: "Academic Block-I (CSE/IT)",
                        staticInfo: "Classrooms 101-312 & Central Server Room",
                        liveTelemetry: "912 inside · GPS >30m filter nominal",
                        status: "OK",
                      },
                      {
                        block: "Academic Block-II (ECE/EEE/MECH)",
                        staticInfo: "Labs, Exam Cell & CAC Conference Hall",
                        liveTelemetry: "1,282 inside · Exam Cell vault locked",
                        status: "OK",
                      },
                      {
                        block: "Girls Hostel Complex (G1/G2)",
                        staticInfo: `Curfew ${catalog.facilities_config.girls_hostel_curfew} · H0201 #G4`,
                        liveTelemetry: "814 IN · 26 Outing · 0 Overdue",
                        status: "OK",
                      },
                      {
                        block: "Boys Hostel Complex (B1/B2/B3)",
                        staticInfo: `Curfew ${catalog.facilities_config.boys_hostel_curfew} · H0201 #G2/#G3`,
                        liveTelemetry: "1,078 IN · 127 Outing · 2 Watch Alerts",
                        status: "WARN",
                      },
                      {
                        block: "Central Library & Auditorium",
                        staticInfo: "Digital Library & Reading Halls",
                        liveTelemetry: "184 inside · Night shift active",
                        status: "OK",
                      },
                    ].map((zone) => (
                      <div key={zone.block} className={`p-3.5 rounded-xl border space-y-1.5 ${subtleBg}`}>
                        <div className="text-xs font-bold">{zone.block}</div>
                        <div className={`text-[11px] ${mutedText}`}>{zone.staticInfo}</div>
                        {telemetryUnlocked ? (
                          <div className={`pt-1.5 mt-1 border-t border-zinc-800 text-[11px] font-mono ${zone.status === "WARN" ? "text-amber-400" : "text-emerald-400"}`}>
                            {zone.liveTelemetry}
                          </div>
                        ) : (
                          <div className="pt-1 text-[11px] font-mono text-zinc-500">
                            Telemetry hidden until Noted audit unlock
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Interactive H0201 Gate Mode & Unmatched Scan Reconciliation */}
                  <div className="pt-3 border-t border-zinc-800 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                      H0201 Gate Terminal Posture & Unmatched Scan Reconciliation
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {gates.map((gate) => (
                        <div key={gate.id} className={`p-3 rounded-lg border space-y-2 ${subtleBg}`}>
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-emerald-400">{gate.id}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                                gate.mode === "LOCKED_DOWN"
                                  ? "bg-rose-500/20 text-rose-400"
                                  : gate.mode === "CURFEW"
                                  ? "bg-amber-500/20 text-amber-400"
                                  : "bg-emerald-500/20 text-emerald-400"
                              }`}
                            >
                              {gate.mode}
                            </span>
                          </div>
                          <div className="font-semibold">{gate.name}</div>
                          <div className="flex items-center justify-between pt-1 gap-1.5 flex-wrap">
                            <div className="inline-flex gap-1">
                              {["OPEN", "CURFEW", "MAINTENANCE"].map((m) => (
                                <button
                                  key={m}
                                  type="button"
                                  onClick={() => {
                                    setGates((prev) => prev.map((g) => (g.id === gate.id ? { ...g, mode: m } : g)));
                                    recordAudit("GATE_MODE_UPDATED", `${gate.id} -> ${m}`, "Principal");
                                    pushToast("Gate Mode Updated", `${gate.id} set to ${m}.`, "info");
                                  }}
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                                    gate.mode === m ? "bg-emerald-600 text-white border-emerald-500" : "border-zinc-700 text-zinc-400"
                                  }`}
                                >
                                  {m}
                                </button>
                              ))}
                            </div>
                            {gate.unmatched_exits > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGates((prev) => prev.map((g) => (g.id === gate.id ? { ...g, unmatched_exits: 0 } : g)));
                                  recordAudit("UNMATCHED_EXIT_RECONCILED", `${gate.id} (${gate.unmatched_exits} scans)`, "Principal");
                                  pushToast("Unmatched Scans Reconciled", `${gate.id} scan anomaly cleared.`, "success");
                                }}
                                className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-semibold"
                              >
                                Reconcile ({gate.unmatched_exits})
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Actionable 5-Step Outpass & Curfew Watch Panel */}
                <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                  <h2 className="text-base font-bold">5-Step Outpass & Curfew Watch</h2>
                  <div className="space-y-2.5 text-xs">
                    {outpasses.map((pass) => (
                      <div key={pass.id} className={`p-3 rounded-lg border space-y-2 ${subtleBg}`}>
                        <div className="flex justify-between font-mono font-bold">
                          <span className="text-emerald-400">{pass.id}</span>
                          <span className="text-amber-400">{pass.status}</span>
                        </div>
                        <div className="font-semibold">{pass.student}</div>
                        <div className={mutedText}>{pass.hostel} · {pass.step}</div>
                        <div className="font-mono text-[11px] text-zinc-400">{pass.due_at}</div>
                        {pass.status !== "CLOSED_VERIFIED" && (
                          <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setOutpasses((prev) =>
                                  prev.map((p) =>
                                    p.id === pass.id ? { ...p, status: "EXTENDED_22:00", due_at: "Extended to 22:00 IST (Principal)" } : p
                                  )
                                );
                                recordAudit("CURFEW_EXTENSION_GRANTED", `${pass.id} (${pass.student})`, "Principal");
                                pushToast("Curfew Extension Granted", `${pass.id} extended to 22:00 IST.`, "info");
                              }}
                              className="px-2 py-1 rounded border border-amber-500/40 bg-amber-500/15 text-amber-300 text-[11px] font-semibold"
                            >
                              Extend Curfew
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOutpasses((prev) =>
                                  prev.map((p) =>
                                    p.id === pass.id ? { ...p, status: "CLOSED_VERIFIED", step: "Step 5: Gate Return Verified" } : p
                                  )
                                );
                                recordAudit("OUTPASS_FORCE_CLOSED", `${pass.id} (${pass.student})`, "Principal");
                                pushToast("Outpass Closed", `${pass.id} marked returned & curfew watch cleared.`, "success");
                              }}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                            >
                              Approve / Close
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* -----------------------------------------------------------------
              WORKBENCH 7: SLA HEATMAP, 8-YR R2 RETENTION & IMMUTABLE AUDIT
          ----------------------------------------------------------------- */}
          {activeWorkbench === "governance" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h1 className="text-xl font-bold">SLA Heatmap, 8-Year Cloudflare R2 Retention & Audit Ledger</h1>
                  <p className={`text-sm ${mutedText}`}>
                    GET /api/principal/sla-heatmap · /api/principal/accreditation/export · /api/principal/topology-alerts/[id]/note
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    recordAudit("NAAC_NBA_R2_AUDIT_EXPORTED", "8-Year WORM Retention & Accreditation Ledger Package", "Principal");
                    pushToast("NAAC / NBA / R2 Package Exported", "Cryptographically signed 8-year ledger bundle generated.", "success");
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Export NAAC / NBA / 8-Yr R2 Ledger
                </button>
              </div>

              {/* 7-Stage SLA Heatmap */}
              <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold">7-Stage Authority Bridge SLA Heatmap</h2>
                  <span className={`text-xs font-mono ${mutedText}`}>Click any stage to inspect</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
                  {SLA_HEATMAP_STAGES.map((st) => {
                    const ratio = st.avg_hrs / st.sla_hrs;
                    const hot = st.breaches >= 3 || ratio > 0.8;
                    return (
                      <button
                        key={st.stage}
                        type="button"
                        onClick={() => setSelectedSlaStage(st)}
                        className={`p-3 rounded-xl border text-left space-y-1 transition-all ${
                          hot
                            ? "border-amber-500/40 bg-amber-500/10"
                            : "border-emerald-500/30 bg-emerald-500/10"
                        }`}
                      >
                        <div className="text-[11px] font-bold truncate">{st.stage}</div>
                        <div className="text-lg font-bold font-mono tabular-nums">{st.avg_hrs}h</div>
                        <div className="text-[10px] font-mono opacity-80">
                          Target {st.sla_hrs}h · {st.breaches} breaches
                        </div>
                      </button>
                    );
                  })}
                </div>
                {selectedSlaStage && (
                  <div className={`p-3 rounded-lg border text-xs flex items-center justify-between ${subtleBg}`}>
                    <span>
                      <strong>{selectedSlaStage.stage}:</strong> Mean resolution {selectedSlaStage.avg_hrs}h against {selectedSlaStage.sla_hrs}h SLA window ({selectedSlaStage.breaches} escalated breaches).
                    </span>
                    <button type="button" onClick={() => setSelectedSlaStage(null)} className="text-zinc-400 hover:text-zinc-200">
                      Dismiss
                    </button>
                  </div>
                )}
              </div>

              {/* SysAdmin Topology Alerts + 8-Year Retention */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Network className="w-4 h-4 text-amber-400" />
                    SysAdmin 1-Click Topology Alerts (Noted Sign-Off)
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    {topologyAlerts.map((alert) => (
                      <div key={alert.id} className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${subtleBg}`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold bg-amber-500/20 text-amber-400">
                              {alert.action}
                            </span>
                            <span className="font-mono text-[11px] text-zinc-400">{alert.timestamp}</span>
                          </div>
                          <div className="font-semibold">{alert.summary}</div>
                          <div className={mutedText}>{alert.actor} · Outbox {alert.outbox_id}</div>
                        </div>
                        {alert.noted ? (
                          <span className="px-2.5 py-1 rounded font-mono text-[11px] font-bold bg-emerald-500/20 text-emerald-400 shrink-0">
                            NOTED
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setTopologyAlerts((prev) =>
                                prev.map((t) => (t.id === alert.id ? { ...t, noted: true } : t))
                              );
                              recordAudit("TOPOLOGY_MUTATION_NOTED", alert.summary, "Principal Noted Sign-Off");
                              pushToast("Topology Alert Noted", "Immutable Principal Noted entry recorded.", "success");
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0"
                          >
                            Mark Noted
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className={`rounded-xl border p-5 space-y-3 ${cardBg}`}>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-400" />
                    Retention Policies (1-Yr Hot Postgres -&gt; 8-Yr Cold R2)
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    {catalog.retention_policies.map((rp) => (
                      <div key={rp.domain} className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${subtleBg}`}>
                        <div>
                          <div className="font-bold">{rp.domain}</div>
                          <div className={mutedText}>{rp.hot_tier} -&gt; {rp.cold_tier}</div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div className="text-emerald-400 font-bold">{rp.status}</div>
                          <div className={mutedText}>{rp.record_count}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Immutable WORM Audit Trail */}
              <div className={`rounded-xl border p-5 space-y-4 ${cardBg}`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-base font-bold">Immutable WORM Audit & Quorum Ledger</h3>
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter audit trail by action, actor, or target..."
                    className={`px-3 py-1.5 rounded-lg border text-xs w-full sm:w-72 ${
                      darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
                    }`}
                  />
                </div>
                <div className="space-y-2 text-xs">
                  {auditTrail
                    .filter((a) => JSON.stringify(a).toLowerCase().includes(auditSearch.toLowerCase()))
                    .map((entry) => (
                      <div key={entry.id} className={`p-3 rounded-lg border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${subtleBg}`}>
                        <div>
                          <span className="font-mono text-emerald-400 font-bold">{entry.action}</span>
                          <span className="mx-2 text-zinc-500">·</span>
                          <span className="font-semibold">{entry.target}</span>
                        </div>
                        <div className="font-mono text-[11px] text-zinc-400">
                          {entry.quorum} · {entry.timestamp}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* =====================================================================
          MOBILE BOTTOM NAVIGATION BAR (375px+ Responsive)
      ===================================================================== */}
      <nav
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-7 py-1.5 px-1 ${
          darkMode ? "bg-[#0C0C0F]/95 border-zinc-800" : "bg-white/95 border-zinc-200"
        }`}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeWorkbench === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveWorkbench(item.id)}
              className={`flex flex-col items-center justify-center py-1 rounded-md text-[10px] font-medium ${
                active ? "text-emerald-400" : mutedText
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-[48px]">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* =====================================================================
          OVERLAY 1: KEYBOARD FOCUSMODE DECK (Shortcut: F)
      ===================================================================== */}
      {focusModeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className={`w-full max-w-xl rounded-2xl border p-6 space-y-5 shadow-2xl ${cardBg}`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-400">
                <Sparkles className="w-4 h-4" />
                <span className="text-xs font-mono font-bold uppercase">
                  FocusMode Triage Deck ({pendingFocusList.length} Remaining)
                </span>
              </div>
              <button type="button" onClick={() => setFocusModeOpen(false)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            {currentFocusItem ? (
              <div className={`p-5 rounded-xl border space-y-3 ${subtleBg}`}>
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-amber-500/20 text-amber-400">
                    {currentFocusItem.category}
                  </span>
                  <span className="text-xs font-mono text-zinc-400">SLA: {currentFocusItem.sla_remaining}</span>
                </div>
                <h3 className="text-lg font-bold">{currentFocusItem.title}</h3>
                <p className={`text-xs ${mutedText}`}>{currentFocusItem.impact_summary}</p>
                <div className="text-xs font-mono text-emerald-400">Endpoint: {currentFocusItem.endpoint}</div>
              </div>
            ) : (
              <div className="p-8 text-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                <div className="text-base font-bold">Executive Focus Queue Cleared!</div>
                <p className={`text-xs ${mutedText}`}>All pending quorum and escalation items are resolved.</p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => setFocusIndex((i) => i + 1)}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-semibold"
              >
                Skip to Next
              </button>
              {currentFocusItem && (
                <button
                  type="button"
                  onClick={() => {
                    if (currentFocusItem.requires_quorum) {
                      setFocusModeOpen(false);
                      setStepUpContext({
                        type: "SIGN_APPROVAL",
                        approvalId: currentFocusItem.id,
                        title: currentFocusItem.title,
                        quorumPartner: currentFocusItem.quorum_partner,
                        partnerSigned: currentFocusItem.partner_signed,
                        warning: `Two-Person Quorum required with ${currentFocusItem.quorum_partner}.`,
                      });
                    } else {
                      setApprovals((prev) =>
                        prev.map((a) => (a.id === currentFocusItem.id ? { ...a, status: "APPROVED" } : a))
                      );
                      setStreakDays((s) => s + 1);
                      recordAudit("FOCUS_DECK_APPROVED", currentFocusItem.title, "Principal Executive");
                      pushToast("Approved in FocusMode", currentFocusItem.title, "success");
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                >
                  {currentFocusItem.requires_quorum ? "Sign Quorum via Step-Up" : "Approve & Advance"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MOBILE BOTTOM NAVIGATION BAR + ALL-WORKBENCHES SHEET (375px+ Touch-First)
      ===================================================================== */}
      <nav
        className={`md:hidden fixed bottom-0 inset-x-0 z-30 border-t grid grid-cols-5 py-1.5 px-1.5 backdrop-blur-md ${
          darkMode ? "bg-[#0C0C0F]/95 border-zinc-800" : "bg-white/95 border-zinc-200"
        }`}
      >
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const active = activeWorkbench === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveWorkbench(item.id);
                setMobileNavOpen(false);
              }}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-semibold min-h-[46px] ${
                active ? "text-emerald-400 bg-emerald-500/10" : mutedText
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-[64px]">{item.shortLabel}</span>
              {item.badge !== null && (
                <span className="absolute top-1 right-2.5 w-2 h-2 rounded-full bg-amber-400" />
              )}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileNavOpen((o) => !o)}
          className={`flex flex-col items-center justify-center py-1.5 rounded-lg text-[11px] font-semibold min-h-[46px] ${
            mobileNavOpen || ["institution", "operations", "governance"].includes(activeWorkbench)
              ? "text-emerald-400 bg-emerald-500/10"
              : mutedText
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          <span>More (3)</span>
        </button>
      </nav>

      {/* Mobile All-7-Workbenches & Tools Drawer */}
      {mobileNavOpen && (
        <div className="md:hidden fixed inset-0 z-40 flex flex-col justify-end bg-black/70 backdrop-blur-xs">
          <div className={`rounded-t-2xl border-t p-5 space-y-4 max-h-[82vh] overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold uppercase text-emerald-400">
                All 7 Principal Workbenches & Tools
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 rounded-lg border border-zinc-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeWorkbench === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveWorkbench(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex items-center justify-between p-3 rounded-xl border text-xs font-semibold ${
                      active ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300" : subtleBg
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 text-emerald-400" />
                      <span>{item.label}</span>
                    </div>
                    {item.badge !== null && (
                      <span className="px-2 py-0.5 rounded-full font-mono text-[11px] bg-zinc-800 text-zinc-200">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setApiDrawerOpen(true);
                }}
                className={`p-3 rounded-xl border text-xs font-semibold text-left ${subtleBg}`}
              >
                <div className="text-emerald-400">22 / 22 APIs</div>
                <div className={`text-[10px] ${mutedText}`}>Contract Ledger</div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 2: POLICY DRY-RUN & LINTER DRAWER (Bottom Sheet on Phone, Right Drawer on Desktop)
      ===================================================================== */}
      {dryRunPolicy && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/65 backdrop-blur-xs">
          <div className={`w-full sm:max-w-xl max-h-[90vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-5 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-400">
                <Sliders className="w-4 h-4" />
                PRE-ACTIVATION POLICY LINTER & DRY-RUN
              </span>
              <button type="button" onClick={() => setDryRunPolicy(null)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-base font-bold">{dryRunPolicy.title}</h3>
              <p className={`text-xs font-mono ${mutedText}`}>
                {dryRunPolicy.version} · Scope: {dryRunPolicy.scope_filter}
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold uppercase tracking-wider text-zinc-400">1. Linter Verification Gate</div>
              {dryRunPolicy.linter_checks.map((chk: any) => (
                <div key={chk.id} className={`p-3 rounded-lg border flex items-start justify-between gap-2 ${subtleBg}`}>
                  <div>
                    <div className="font-semibold">{chk.label}</div>
                    <div className={mutedText}>{chk.detail}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                      chk.passed ? "bg-emerald-500/20 text-emerald-400" : "bg-rose-500/20 text-rose-400"
                    }`}
                  >
                    {chk.passed ? "PASS" : "BLOCKER"}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold uppercase tracking-wider text-zinc-400">2. Cohort Dry-Run Impact Deltas</div>
              {dryRunPolicy.dry_run_deltas.map((d: any) => (
                <div key={d.metric} className={`p-3 rounded-lg border flex items-center justify-between ${subtleBg}`}>
                  <span>{d.metric}</span>
                  <span className="font-mono font-bold text-emerald-400">
                    {d.before} -&gt; {d.after} ({d.delta})
                  </span>
                </div>
              ))}
            </div>

            <label className={`p-3 rounded-lg border flex items-center justify-between text-xs cursor-pointer ${subtleBg}`}>
              <span>Retroactive Mid-Semester Override Mode</span>
              <input
                type="checkbox"
                checked={retroactiveMode}
                onChange={(e) => setRetroactiveMode(e.target.checked)}
                className="accent-emerald-500"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDryRunPolicy(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-semibold"
              >
                Close
              </button>
              <button
                type="button"
                disabled={dryRunPolicy.linter_checks.some((c: any) => !c.passed)}
                onClick={() => {
                  const target = dryRunPolicy;
                  setDryRunPolicy(null);
                  setStepUpContext({
                    type: "PUBLISH_POLICY",
                    policyId: target.id,
                    title: `Publish Policy: ${target.title}`,
                    quorumPartner: "OIE (Dr. K. Venkateswarlu)",
                    partnerSigned: true,
                    warning: `Activates ${target.version} with rollback pointer ${target.rollback_pointer}.`,
                  });
                }}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold"
              >
                Proceed to Step-Up Quorum Publish
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 3: STEP-UP MFA & TWO-PERSON QUORUM MODAL
      ===================================================================== */}
      {stepUpContext && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400">
                <KeyRound className="w-4 h-4" />
                STEP-UP MFA & TWO-PERSON QUORUM
              </span>
              <button type="button" onClick={() => setStepUpContext(null)} className="p-1 rounded border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-base font-bold">{stepUpContext.title}</h3>
            <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/30 p-3 rounded-lg">
              {stepUpContext.warning}
            </p>

            <div className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-2 ${subtleBg}`}>
              <span>Quorum Co-Signer: {stepUpContext.quorumPartner}</span>
              {stepUpContext.partnerSigned || stepUpPartnerVerified ? (
                <span className="px-2 py-0.5 rounded font-mono font-bold bg-emerald-500/20 text-emerald-400">
                  CO-SIGNED
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setStepUpPartnerVerified(true)}
                  className="px-2.5 py-1 rounded font-mono text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30"
                >
                  Verify Partner Token
                </button>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <label className="block font-semibold">Principal 6-Digit TOTP / Passkey Code</label>
              <input
                type="text"
                maxLength={6}
                value={stepUpCode}
                onChange={(e) => setStepUpCode(e.target.value)}
                placeholder="Enter 6-digit code (e.g. 482910)"
                className={`w-full px-3 py-2 rounded-lg border font-mono ${
                  darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
                }`}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStepUpContext(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeStepUpAction}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Commit Quorum Signature
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 4: AUDITED EMERGENCY TELEMETRY MODAL (NOTED AUDIT)
      ===================================================================== */}
      {telemetryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs">
          <div className={`w-full max-w-md rounded-2xl border p-5 sm:p-6 space-y-4 shadow-2xl ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-amber-400">
                POST /api/principal/telemetry/audit-access
              </span>
              <button type="button" onClick={() => setTelemetryModalOpen(false)} className="p-1 rounded border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-base font-bold">Audited Live Telemetry Access</h3>
            <p className={`text-xs ${mutedText}`}>
              Accessing live H0201 gate streams and &gt;30m-filtered GPS zones writes an immutable{" "}
              <strong className="text-zinc-200">Noted</strong> audit log entry.
            </p>
            <textarea
              rows={3}
              value={telemetryReason}
              onChange={(e) => setTelemetryReason(e.target.value)}
              placeholder="Enter mandatory audit reason (e.g., Night curfew perimeter inspection)..."
              className={`w-full p-3 rounded-lg border text-xs ${
                darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
              }`}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTelemetryModalOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUnlockTelemetry}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold"
              >
                Log Noted & Unlock Telemetry
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 5: FIELD DETAIL DRAWER (Bottom Sheet on Phone, Right Drawer on Desktop)
      ===================================================================== */}
      {fieldDetail && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/60 backdrop-blur-xs">
          <div className={`w-full sm:max-w-md max-h-[85vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-4 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400">GOVERNED FIELD LINEAGE</span>
              <button type="button" onClick={() => setFieldDetail(null)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-lg font-bold">
              {fieldDetail.label}: <span className="font-mono text-emerald-400">{fieldDetail.value}</span>
            </h3>
            <div className="space-y-2.5 text-xs">
              <div className={`p-3 rounded-lg border ${subtleBg}`}>
                <div className="font-bold">Lock Reason</div>
                <div className={mutedText}>{fieldDetail.lockReason}</div>
              </div>
              <div className={`p-3 rounded-lg border ${subtleBg}`}>
                <div className="font-bold">Steward -&gt; Owner -&gt; Custodian</div>
                <div className={mutedText}>
                  {fieldDetail.steward} -&gt; {fieldDetail.owner} -&gt; {fieldDetail.custodian}
                </div>
              </div>
              <div className={`p-3 rounded-lg border ${subtleBg}`}>
                <div className="font-bold">Version Lineage & Outbox</div>
                <div className={`font-mono ${mutedText}`}>{fieldDetail.lineage}</div>
                <div className="font-mono text-emerald-400 mt-1">{fieldDetail.outboxEvent}</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 6: ENTITY INSPECTOR DRAWER (Bottom Sheet on Phone, Right Drawer on Desktop)
      ===================================================================== */}
      {entityInspector && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/60 backdrop-blur-xs">
          <div className={`w-full sm:max-w-md max-h-[85vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-4 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400 uppercase">{entityInspector.kind}</span>
              <button type="button" onClick={() => setEntityInspector(null)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="text-lg font-bold">{entityInspector.title}</h3>
            <pre className={`p-3.5 rounded-xl border text-xs font-mono overflow-x-auto ${subtleBg}`}>
              {JSON.stringify(entityInspector, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 7: 22/22 API COVERAGE DRAWER (Bottom Sheet on Phone, Right Drawer on Desktop)
      ===================================================================== */}
      {apiDrawerOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/60 backdrop-blur-xs">
          <div className={`w-full sm:max-w-xl max-h-[88vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-4 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-emerald-400">
                PRINCIPAL API CONTRACT LEDGER ({PRINCIPAL_API_COVERAGE.length} ENDPOINTS)
              </span>
              <button type="button" onClick={() => setApiDrawerOpen(false)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {PRINCIPAL_API_COVERAGE.map((ep) => (
                <div key={ep.path} className={`p-3 rounded-lg border space-y-1 ${subtleBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-emerald-400">
                      {ep.method} {ep.path}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800">{ep.workbench}</span>
                  </div>
                  <div className={mutedText}>{ep.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 8: COMMAND PALETTE (⌘K) & DEV HARNESS
      ===================================================================== */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-black/75 backdrop-blur-xs">
          <div className={`w-full max-w-lg rounded-2xl border p-4 space-y-3 shadow-2xl ${cardBg}`}>
            <div className="flex items-center gap-2 border-b border-zinc-800 pb-2.5">
              <Search className="w-4 h-4 text-emerald-400" />
              <input
                autoFocus
                type="text"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to workbench or execute executive command..."
                className="w-full bg-transparent text-sm outline-none"
              />
              <button type="button" onClick={() => setCmdOpen(false)} className="text-xs font-mono text-zinc-400">
                ESC
              </button>
            </div>
            <div className="space-y-1 text-xs max-h-72 overflow-y-auto">
              {navItems
                .filter((n) => n.label.toLowerCase().includes(cmdQuery.toLowerCase()))
                .map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      setActiveWorkbench(n.id);
                      setCmdOpen(false);
                      setCmdQuery("");
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-emerald-500/15 flex items-center justify-between"
                  >
                    <span className="font-semibold">{n.label}</span>
                    <span className="font-mono text-[10px] text-zinc-400">SWITCH WORKBENCH</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {harnessOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/60 backdrop-blur-xs">
          <div className={`w-full sm:max-w-md max-h-[85vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-4 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono font-bold text-amber-400">PRINCIPAL DEV HARNESS (REVERSIBLE)</span>
              <button type="button" onClick={() => setHarnessOpen(false)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className={`text-xs ${mutedText}`}>
              Simulate live institutional edge cases, linter blockers, circuit breakers, and quorum workflows.
            </p>
            <div className="space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setPolicies((prev) =>
                    prev.map((p) =>
                      p.id === "pol-condonation-fee"
                        ? {
                            ...p,
                            linter_checks: [
                              {
                                id: "tstz",
                                label: "Overlapping tstzrange detected on ODD_2026",
                                passed: false,
                                detail: "Conflicts with active slab 2026-08-01..2026-12-15.",
                              },
                              ...p.linter_checks.slice(1),
                            ],
                          }
                        : p
                    )
                  );
                  setActiveWorkbench("policies");
                  setHarnessOpen(false);
                  pushToast("Harness: Linter Overlap Injected", "Publish button now blocked until window overlap is resolved.", "warning");
                }}
                className="w-full p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 text-left font-semibold hover:bg-amber-500/20"
              >
                1. Inject Policy Linter tstzrange Overlap Error
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalog((prev) => ({
                    ...prev,
                    academic_policy: { ...prev.academic_policy, condonation_min_pct: 60 },
                  }));
                  pushToast("Harness: Flood Relaxation (65% -> 60%)", "+38 students shifted from Detained into CAC Condonation band.", "info");
                }}
                className="w-full p-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-left font-semibold hover:bg-emerald-500/20"
              >
                2. Simulate Mid-Semester Flood Condonation Relaxation (65% -&gt; 60%)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalog((prev) => ({ ...prev, llm_circuit_open: !prev.llm_circuit_open }));
                  pushToast("Harness: Toggled LLM Circuit Breaker", "Deterministic KB fast-lookup mode toggled.", "warning");
                }}
                className="w-full p-3 rounded-lg border border-zinc-700 text-left font-semibold hover:bg-zinc-800"
              >
                3. Toggle LLM Circuit Breaker (Deterministic Fallback)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCatalog(INITIAL_CATALOG);
                  setPolicies(INITIAL_POLICIES);
                  setApprovals(INITIAL_APPROVAL_QUEUE);
                  setCampusLockdown({ active: false, scope: "Perimeter & Hostel H0201 Gates", blockedAttempts: 0 });
                  pushToast("Harness Reset", "Restored baseline JNTUHCEJ catalog & queues.", "success");
                }}
                className="w-full p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-left font-semibold text-rose-300 hover:bg-rose-500/20"
              >
                4. Reset All Simulated Harness State
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          OVERLAY 9: SCHEMA-DRIVEN EXECUTIVE ACTION DRAWER (Circular / Work Order / Delegate / Lockdown)
      ===================================================================== */}
      {schemaDrawer && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end bg-black/60 backdrop-blur-xs">
          <form onSubmit={handleSchemaFormSubmit} className={`w-full sm:max-w-md max-h-[88vh] sm:max-h-full sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l p-5 sm:p-6 space-y-5 overflow-y-auto ${cardBg}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-emerald-400 uppercase">
                ZERO-DEPLOY SCHEMA ACTION · {schemaDrawer.mode}
              </span>
              <button type="button" onClick={() => setSchemaDrawer(null)} className="p-1.5 rounded-lg border border-zinc-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-lg font-bold">
              {schemaDrawer.mode === "CIRCULAR"
                ? "Issue Official Circular & Index RAG"
                : schemaDrawer.mode === "WORK_ORDER"
                ? `Dispatch Work Order -> ${schemaDrawer.prefill?.workerName}`
                : schemaDrawer.mode === "DELEGATE"
                ? "Nominate & Activate Officer Leave Delegate"
                : "Configure Scoped Campus Lockdown"}
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">
                  {schemaDrawer.mode === "CIRCULAR"
                    ? "Circular Subject & Directive Title"
                    : schemaDrawer.mode === "WORK_ORDER"
                    ? "Location & Maintenance Issue Summary"
                    : schemaDrawer.mode === "DELEGATE"
                    ? "Officer Proceeding on Leave"
                    : "Target Lockdown Scope (Block / Gate / Perimeter)"}
                </label>
                <input
                  required
                  type="text"
                  value={schemaFormValues.field1}
                  onChange={(e) => setSchemaFormValues((v) => ({ ...v, field1: e.target.value }))}
                  placeholder={
                    schemaDrawer.mode === "CIRCULAR"
                      ? "e.g., B.Tech Autonomous Semester End Exam Hall Ticket Guidelines"
                      : schemaDrawer.mode === "WORK_ORDER"
                      ? "e.g., Block-I Server Room UPS Battery Check"
                      : schemaDrawer.mode === "DELEGATE"
                      ? "e.g., Dr. V. Padmaja (HOD EEE)"
                      : "e.g., Boys & Girls Hostel Perimeter Gates"
                  }
                  className={`w-full px-3 py-2 rounded-lg border ${
                    darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
                  }`}
                />
              </div>

              {schemaDrawer.mode === "DELEGATE" && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">Nominated Acting Delegate</label>
                    <input
                      required
                      type="text"
                      value={schemaFormValues.field2}
                      onChange={(e) => setSchemaFormValues((v) => ({ ...v, field2: e.target.value }))}
                      placeholder="e.g., Dr. S. Kumar (Professor, EEE)"
                      className={`w-full px-3 py-2 rounded-lg border ${
                        darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Leave Reason & Auto-Expiry Window</label>
                    <input
                      required
                      type="text"
                      value={schemaFormValues.field3}
                      onChange={(e) => setSchemaFormValues((v) => ({ ...v, field3: e.target.value }))}
                      placeholder="e.g., University BOS Duty (2026-12-01 -> 2026-12-05)"
                      className={`w-full px-3 py-2 rounded-lg border ${
                        darkMode ? "bg-zinc-900 border-zinc-700" : "bg-white border-zinc-300"
                      }`}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-4 border-t border-zinc-800">
              <button type="button" onClick={() => setSchemaDrawer(null)} className="px-3.5 py-2 rounded-lg border border-zinc-700 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
                {schemaDrawer.mode === "SCOPED_LOCKDOWN" ? "Proceed to Step-Up Quorum" : "Execute & Commit"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          TOAST STACK
      ===================================================================== */}
      <div className="fixed bottom-20 md:bottom-5 left-3 right-3 sm:left-auto sm:right-4 z-50 space-y-2 sm:max-w-sm sm:w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto p-3.5 rounded-xl border shadow-lg backdrop-blur-md text-xs space-y-0.5 ${
              t.tone === "danger"
                ? "bg-rose-950/90 border-rose-700 text-rose-100"
                : t.tone === "warning"
                ? "bg-amber-950/90 border-amber-700 text-amber-100"
                : "bg-zinc-900/95 border-emerald-700/70 text-zinc-100"
            }`}
          >
            <div className="font-bold">{t.title}</div>
            <div className="opacity-85">{t.detail}</div>
          </div>
        ))}
      </div>
    </div>
  );
}