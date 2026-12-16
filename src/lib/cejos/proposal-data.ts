export interface Division {
  id: string;
  name: string;
  agents: string[];
  pilotPriority?: number;
  pilotLabel?: string;
  phase?: string;
}

export interface AutonomyLevel {
  label: string;
  tier: "auto" | "approval" | "quorum";
  items: string[];
}

export interface PlaneRow {
  plane: string;
  components: string[];
  purpose: string;
}

export interface KernelEngine {
  name: string;
  description: string;
}

export interface LoopGuard {
  id: string;
  name: string;
  trigger: string;
  mechanism: string;
}

export interface Workbench {
  role: string;
  features: string[];
}

export interface Sprint {
  weeks: string;
  title: string;
  items: string[];
}

export interface RamBreakdown {
  component: string;
  gb: number;
}

export interface Tier {
  name: string;
  desc: string;
}

export interface KickoffDoc {
  id: number;
  title: string;
  detail: string;
}

// ── Divisions & Agents ────────────────────────────────────────────
export const divisions: Division[] = [
  {
    id: "academic",
    name: "Academic",
    agents: [
      "academic",
      "curriculum",
      "timetable",
      "attendance",
      "faculty",
      "learning",
      "research",
    ],
    pilotPriority: 2,
    pilotLabel: "Academic Regulations",
  },
  {
    id: "examination",
    name: "Examination",
    agents: [
      "exam_controller",
      "exam_scheduler",
      "registration",
      "evaluation",
      "results",
      "grievance",
      "notification",
    ],
    phase: "Phase 2 — Strict Human Control",
  },
  {
    id: "student-services",
    name: "Student Services",
    agents: [
      "helpdesk",
      "admission",
      "scholarship",
      "certificate",
      "placement",
      "hostel",
      "parent_comm",
      "career",
    ],
    pilotPriority: 3,
    pilotLabel: "University Helpdesk",
  },
  {
    id: "administration",
    name: "Administration",
    agents: [
      "principal_assistant",
      "office",
      "approval",
      "hr",
      "finance",
      "procurement",
      "compliance",
      "documentation",
    ],
    pilotPriority: 1,
    pilotLabel: "Principal Executive",
  },
  {
    id: "infrastructure",
    name: "Infrastructure",
    agents: [
      "campus_ops",
      "gate_monitor",
      "network",
      "server",
      "security",
      "energy",
      "facility",
      "asset",
    ],
    pilotPriority: 5,
    pilotLabel: "Infrastructure",
  },
  {
    id: "intelligence",
    name: "Intelligence",
    agents: [
      "institutional_analytics",
      "accreditation",
      "prediction",
      "reporting",
      "research_analytics",
      "decision_support",
    ],
    pilotPriority: 4,
    pilotLabel: "Reporting & Analytics",
  },
  {
    id: "communication",
    name: "Communication",
    agents: [
      "email",
      "circular",
      "meeting",
      "reminder",
      "translation",
      "public_info",
    ],
    phase: "Supporting v0.1",
  },
  {
    id: "research-teaching",
    name: "Research & Teaching",
    agents: [
      "professor_assistant",
      "question_bank",
      "lab_assistant",
      "project_mentor",
      "plagiarism_review",
      "library_research",
    ],
    phase: "Phase 2+",
  },
];

export const autonomyLevels: AutonomyLevel[] = [
  {
    label: "Automatic",
    tier: "auto",
    items: [
      "Search university documents",
      "Analyze attendance patterns",
      "Detect server/gate failures",
      "Generate reports and drafts",
      "Send routine policy-approved reminders",
    ],
  },
  {
    label: "Approval Required (1-Click Telegram)",
    tier: "approval",
    items: [
      "Class reschedules & lab swaps",
      "Routine announcements",
      "Standard outing passes (post-parent clearance)",
      "Promoting staged FAQs to confirmed_knowledge",
    ],
  },
  {
    label: "Human-Controlled Quorum",
    tier: "quorum",
    items: [
      "Altering marks",
      "Publishing exam results",
      "Changing DEBARRED/detained status",
      "Publishing regulations (JJR23 → JJR27)",
      "Editing fee/attendance slabs",
      "Campus lockdowns",
      "Financial disbursements",
      "Modifying governance_matrix (Immutable: PRINCIPAL + SYSADMIN)",
    ],
  },
];

export const planes: PlaneRow[] = [
  {
    plane: "Control Plane (Central Cloud)",
    components: [
      "Tenant Registry",
      "AUTOPILOT Orchestrator",
      "Agent Registry (48 manifests)",
      "OmniRoute Model Gateway",
      "SaaS Metering/Billing",
    ],
    purpose:
      "Update agents, workflows, and model routing once for all institutions without touching campus servers",
  },
  {
    plane: "Data Plane (Per-Institution)",
    components: [
      "Isolated PostgreSQL + pgvector (strict tenant_id + RLS)",
      "policy_versions",
      "Authoritative records",
      "8-year Cloudflare R2 cold archive",
    ],
    purpose:
      "Institution retains full data ownership; zero cross-tenant leaks or stale circular retrieval",
  },
  {
    plane: "Execution Plane (Campus Edge)",
    components: [
      "Redis-backed Python/FastAPI workers",
      "integration_adapters (Gate Monitor, H0201, Email, Prometheus)",
      "Outbound encrypted tunnel (Tailscale/Cloudflare)",
    ],
    purpose:
      "Connects safely to private campus hardware without exposing local database ports to the internet",
  },
];

export const kernelEngines: KernelEngine[] = [
  {
    name: "JSONLogic Evaluator",
    description:
      "Runs identical attendance/eligibility/fee rules on backend and frontend from GET /api/config/catalog",
  },
  {
    name: "Transactional Outbox Relay",
    description:
      "Single-ACID-transaction event emission (FOR UPDATE SKIP LOCKED) with deterministic idempotency keys",
  },
  {
    name: "Deadline Watch Ticker",
    description:
      "1-minute sweep that catches missing events: missed curfew punches, breached SLAs, semester rollovers",
  },
  {
    name: "Pre-Activation Policy Linter",
    description:
      "Blocks DRAFT → ACTIVE if tstzrange windows overlap, cohorts lack rules, or escalation chains reference retired roles",
  },
  {
    name: "JSON-Schema Form Renderer",
    description:
      "Renders Outing Passes, Mess Rebates, Condonation Appeals, and Grievances dynamically from DB with zero frontend redeploy",
  },
];

export const loopGuards: LoopGuard[] = [
  {
    id: "loop-1",
    name: "Outbox & ECA Loop",
    trigger: "Upstream corrections (post-lock attendance/mark amendments)",
    mechanism:
      "Re-emits ATTENDANCE_LOCKED to auto-unlock Hall Tickets; zero manual DB fixes",
  },
  {
    id: "loop-2",
    name: "Silence & Deadline Loop",
    trigger: "Missing events (unreturned curfew pass, ignored doubt SLA)",
    mechanism:
      "1-minute deadline_watches sweep auto-escalates along escalation_chain[]",
  },
  {
    id: "loop-3",
    name: "Self-Teaching Knowledge Loop",
    trigger: "Repeated @agent abstentions (3+ similar misses)",
    mechanism:
      "Auto-clusters into 1 Knowledge Gap Card; 1 approved answer permanently promotes to confirmed_knowledge",
  },
  {
    id: "loop-4",
    name: "Circular Recall & Tombstone",
    trigger: "Recalled or revised official circular",
    mechanism:
      "Sets tombstoned_at on RAG vectors; stamps SUPERSEDED on chat cards with corrigendum link; cancels pending drafts",
  },
  {
    id: "loop-5",
    name: "Messy Hardware Guard",
    trigger: "Double punches, offline terminals, noisy GPS",
    mechanism:
      "300s duplicate-punch debounce; non-blocking UNMATCHED_EXIT/ENTRY reconciliation; 30m GPS cutoff; H0201 as ground truth",
  },
  {
    id: "loop-6",
    name: "LLM Outage Circuit Breaker",
    trigger: "Model provider timeout (60s health-check fail)",
    mechanism:
      "Flips llm_circuit_open = true; degrades gracefully to deterministic verified-KB/SQL Fast-Lookup Mode",
  },
];

export const workbenches: Workbench[] = [
  {
    role: "Student Workbench",
    features: [
      "Context-shifting KPI strip: Hall Ticket Gate, Attendance Buffer, Next Deadline, Dues",
      "What-If Attendance Simulator (live slider: ≥75% Safe / 65–74% Condonation / <65% Detained)",
      "Subject Deep-Dive: unit-wise syllabus, pending topics, two-way Faculty chat + Course Agent",
      "Course Registration with prerequisite/credit checks",
      "Hostel 5-Step Pass QR & 3+ Day Mess Rebate (₹250 rent, ₹750 maint, ₹65–₹84/day)",
      "3-Tab Authority Bridge: Class Feed, @agent, Private Vault",
    ],
  },
  {
    role: "Faculty Workbench",
    features: [
      "~1-Hr Pre-Class YES/NO Confirmation",
      "Ultra-fast roll call: Blank → Green (Present) → Red (Absent), 1-tap, no Late state",
      "Auto/custom period assignment",
      "CIE/Lab marks grid (-1 absent sentinel)",
      "Mentee risk list",
      "Knowledge Gap Card one-click publishing [JJR23 · CSE-A · Official]",
    ],
  },
  {
    role: "HOD & OIE Workbenches",
    features: [
      "Live cross-section class execution & headcount rings",
      "Stage-2 SLA escalation queues",
      "RC/RV & Hall Ticket clearance gates",
      "JJR27 regulation & Annual Rollover drafting",
      "Document Scanner → Auto-Request/Apply: extracts circular rules/marks into verified change packets",
    ],
  },
  {
    role: "Principal Executive Mission Control",
    features: [
      "Command & Focus Mode (F shortcut)",
      "Policy Studio: PolicyDryRunDrawer + 1-click rollback_pointer",
      "Annual Rollover Wizard",
      "Quorum & Leave Delegations",
      "Complete Campus Registers: Students, Faculty, Admin Staff, Workers/Estate",
      "Audited Emergency Telemetry: static wayfinding default; mandatory reason-logged Noted audit to unlock H0201/30m GPS",
      "8-Year Cold R2 NAAC/NBA/NIRF Audit Export",
    ],
  },
  {
    role: "SysAdmin / Custodian",
    features: [
      "1-Click Topology: add_course, add_network, rebuild_hierarchy (auto-alert to Principal)",
      "integration_adapters management",
      "runtime_profiles configuration",
      "domain_outbox DLQ replay",
      "llm_circuit_open controls",
    ],
  },
];

export const sprints: Sprint[] = [
  {
    weeks: "Weeks 1–2",
    title: "Foundation",
    items: [
      "Monorepo scaffold",
      "Multi-tenant DB + RLS migrations",
      "Auth system",
      "Agent Manifest spec",
      "AUTOPILOT interfaces",
    ],
  },
  {
    weeks: "Weeks 3–4",
    title: "Agent Runtime",
    items: [
      "Agent Registry",
      "OmniRoute gateway",
      "Planner",
      "Tool registry",
      "Policy Engine",
      "Redis worker queue",
    ],
  },
  {
    weeks: "Weeks 5–6",
    title: "Institutional Intelligence",
    items: [
      "Document ingestion + OCR",
      "pgvector search",
      "Regulation versioning",
      "Citation retrieval",
      "5-layer memory",
    ],
  },
  {
    weeks: "Weeks 7–8",
    title: "First 5 Agents",
    items: [
      "Principal Executive",
      "Academic Regulations",
      "Helpdesk",
      "Reporting & Analytics",
      "Communication",
    ],
  },
  {
    weeks: "Weeks 9–10",
    title: "Workflows & Connectors",
    items: [
      "Gate Monitor connector",
      "Email connector",
      "Prometheus connector",
      "Approval Engine",
      "Durable workflows",
    ],
  },
  {
    weeks: "Weeks 11–12",
    title: "SaaS Multi-Tenancy",
    items: [
      "Tenant provisioning",
      "Quotas + metering",
      "Configuration catalog",
      "Agent installations",
    ],
  },
  {
    weeks: "Weeks 13–14",
    title: "Security & Reliability",
    items: [
      "Tenant-isolation RLS tests",
      "PDF prompt-injection tests",
      "Failure injection",
      "Backup/restore drills",
    ],
  },
  {
    weeks: "Weeks 15–16",
    title: "JNTUHCEJ Pilot",
    items: ["UAT", "Live workflow evaluation", "Tuning", "Handover"],
  },
];

export const ramBreakdown: RamBreakdown[] = [
  { component: "OS & Docker overhead", gb: 1.2 },
  { component: "PostgreSQL + pgvector", gb: 1.5 },
  { component: "Redis", gb: 0.25 },
  { component: "API & Web", gb: 1.0 },
  { component: "Agent Runtime & Workers", gb: 1.5 },
  { component: "Prometheus/Grafana/Loki", gb: 0.8 },
  { component: "Reserved Headroom", gb: 1.75 },
];

export const tiers: Tier[] = [
  {
    name: "Starter",
    desc: "Small colleges: Helpdesk, KB, basic agents",
  },
  {
    name: "Professional",
    desc: "Autonomous colleges: Workflows, analytics, connectors",
  },
  {
    name: "Enterprise",
    desc: "Universities: Dedicated infra, advanced governance",
  },
  {
    name: "Institutional Private",
    desc: "Large institutions: Private edge execution, custom integrations",
  },
];

export const kickoffDocs: KickoffDoc[] = [
  {
    id: 1,
    title: "Unabridged JJR23 Academic Regulations PDF",
    detail: "Subject credit matrices, readmission equivalency, promotion rules",
  },
  {
    id: 2,
    title: "Hostel Outing Pass Quota & Curfew Relaxation Circulars",
    detail: "Weekend quotas, competitive-exam extensions",
  },
  {
    id: 3,
    title: "Official Mess Rebate Form Template",
    detail: "3+ day continuous absence tracking",
  },
  {
    id: 4,
    title: "Zonal Anti-Ragging Squad Roster",
    detail: "Hourly patrol assignments across 14 campus zones",
  },
  {
    id: 5,
    title: "Campus Dispensary Duty Schedule",
    detail: "Medical rosters, emergency call schedules",
  },
  {
    id: 6,
    title: "Fee Structure for Self-Financed M.Tech Specializations",
    detail: "EPS, ED, DSCE, CSE, IT",
  },
];

export const heroMetrics = [
  { value: "1", label: "Reusable Runtime", sub: "AUTOPILOT core" },
  { value: "48", label: "Logical Agents", sub: "across 8 Divisions" },
  { value: "19", label: "Campus Roles", sub: "consolidated workbenches" },
  { value: "5", label: "Kernel Engines", sub: "zero-hardcoded law" },
  { value: "6", label: "Reliability Guards", sub: "blind-spot closers" },
  { value: "8 GB", label: "Edge Footprint", sub: "CPU-only Debian" },
  { value: "16 wks", label: "Pilot Roadmap", sub: "Core v0.1" },
];
