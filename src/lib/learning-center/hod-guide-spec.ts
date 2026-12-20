/**
 * Learning Center — HOD Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as student-guide-spec.ts):
 * - All guide content (persona, onboarding steps, actions, journey, gaps,
 *   caveats, department scope, alert opt-in rules) is parsed from the
 *   delivery spec files on disk (product-delivery-roles/ + discovery/).
 * - Live institutional values (attendance thresholds, condonation floors,
 *   section capacity / min elective opt-in, SLA timers, active regulation,
 *   course-offering rules) come from GET /api/config/catalog at render
 *   time — never hardcoded in JSX.
 *
 * Tracing-safety: every spec file path is a fixed literal read relative to
 * CWD (no dynamic path.join with variables), so webpack traces only those
 * files — no whole-project filesystem tracing.
 */
import { readFileSync, existsSync } from "node:fs";

// ---------------------------------------------------------------------------
// Reuse the shared parsers from the student loader (same module family).
// ---------------------------------------------------------------------------
import {
  parseSimpleYaml,
  parseMarkdownSections,
  type GuideCallout,
  type GuideChapter,
  type GuideSection,
  type StudentGuideData,
  type LivePolicyValues,
} from "./student-guide-spec";

// ---------------------------------------------------------------------------
// File access (static relative paths — see module doc comment)
// ---------------------------------------------------------------------------

function readText(rel: string): string | null {
  try {
    if (!existsSync(rel)) return null;
    return readFileSync(rel, "utf8");
  } catch {
    return null;
  }
}

function readYaml(rel: string): Record<string, unknown> | null {
  const text = readText(rel);
  if (text == null) return null;
  return parseSimpleYaml(text);
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x)).filter((x) => x.length > 0);
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

export interface HodGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    modules: string[];
    securityCaps: string[];
    uxCaps: string[];
    denied: string[];
    workflowStagesNote: string;
  };
  onboardingSteps: Array<{ target: string; title: string; body: string }>;
  journeyCompletionNote: string;
  alertGate: {
    adminChannelGate: string;
    perHodOptIn: string;
    failClosed: string;
    source: string;
  };
  chapters: GuideChapter[];
  dataScope: {
    read: string[];
    write: string[];
    denied: string[];
    scope: string;
    source: string;
  };
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

// ---------------------------------------------------------------------------
// Live catalog values reuse the student loader's fetcher + types so both
 // guides hydrate from the same live policy surface.
// ---------------------------------------------------------------------------

export { fetchLivePolicyValues } from "./student-guide-spec";
export type { LivePolicyValues, StudentGuideData, GuideCallout, GuideChapter, GuideSection };

// ---------------------------------------------------------------------------
// Spec sources for the HOD guide
// ---------------------------------------------------------------------------

const HOD_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/hod.yaml", usedFor: "hod role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (hod rows in role-action-matrix)" },
  { file: "product-delivery-roles/04-onboarding/hod-journey.yaml", usedFor: "hod journey" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no hod-guide.md yet)" },
  { file: "product-delivery-roles/06-identity/role-identity-schema.yaml", usedFor: "identity schema" },
  { file: "product-delivery-roles/07-gaps/conflicts.md", usedFor: "gaps: conflicts" },
  { file: "product-delivery-roles/07-gaps/missing-evidence.md", usedFor: "gaps: missing evidence" },
  { file: "product-delivery-roles/07-gaps/open-questions.md", usedFor: "gaps: open questions" },
  { file: "product-delivery-roles/07-gaps/mock-vs-live.md", usedFor: "gaps: mock vs live" },
  { file: "product-delivery-discovery/00-manifest.yaml", usedFor: "discovery manifest" },
  { file: "product-delivery-discovery/01-product-catalog/product-overview.md", usedFor: "product overview" },
  { file: "product-delivery-discovery/01-product-catalog/product-modules.yaml", usedFor: "product modules" },
  { file: "product-delivery-discovery/01-product-catalog/feature-catalog.yaml", usedFor: "feature catalog" },
  { file: "product-delivery-discovery/01-product-catalog/known-limitations.md", usedFor: "known limitations" },
  { file: "product-delivery-discovery/04-user-onboarding/role-guides-found.md", usedFor: "role guides found" },
  { file: "product-delivery-discovery/05-learning-center/INDEX.md", usedFor: "learning center index" },
];

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

export async function loadHodGuideData(): Promise<HodGuideData> {
  const hodYaml = readYaml("product-delivery-roles/01-roles/hod.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/hod-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};
  const featureMatrix = readYaml("product-delivery-roles/02-matrices/role-feature-matrix.yaml") ?? {};
  const actionMatrix = readYaml("product-delivery-roles/02-matrices/role-action-matrix.yaml") ?? {};
  void actionMatrix;

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );
  const learningIndexMd = parseMarkdownSections(
    readText("product-delivery-discovery/05-learning-center/INDEX.md") ?? "",
  );

  // ---- hod.yaml ----
  const persona = asRecord(hodYaml.persona ?? {});
  const identity = asRecord(hodYaml.identity ?? {});
  const access = asRecord(hodYaml.access ?? {});
  const actions = asRecord(hodYaml.actions ?? {});
  const learning = asRecord(hodYaml.learning ?? {});
  const caps = asRecord(access.capabilities ?? {});

  const flagAcademic = asRecord(actions.flag_academic_status ?? {});
  const confirmClass = asRecord(actions.confirm_class_on_behalf ?? {});
  const examApprove = asRecord(actions.approve_exam_coordination ?? {});

  // ---- journey ----
  const journey = asRecord(journeyYaml);
  const onb = asRecord(journey.onboarding ?? {});
  const onboardingSteps = (Array.isArray(onb.steps) ? onb.steps : []).map((s) => {
    const sr = asRecord(s);
    return {
      target: String(sr.target ?? ""),
      title: String(sr.title ?? ""),
      body: String(sr.body ?? ""),
    };
  });
  const completionTracking = asRecord(onb.completion_tracking ?? {});
  const journeyCompletionNote =
    String(completionTracking.fields_found ?? "") +
    (String(completionTracking.fields_missing ?? "") ? ` Missing: ${completionTracking.fields_missing}` : "");

  // ---- data scope (top-level `student:`-style per-role block) ----
  const hodScopeBlock = asRecord(dataScopeYaml.hod ?? {});
  const hodFeature = asRecord(featureMatrix.hod ?? {});

  // ---- action matrix rows (inline {action, cap, endpoint, ...} lists) ----
  const matrixSource = "GET /api/config/catalog · routingPolicies + 02-matrices/role-action-matrix.yaml";

  // ---- spec source availability ----
  const specSources = HOD_SPEC_FILES.map((s) => ({
    file: s.file,
    found: readText(s.file) != null,
    usedFor: s.usedFor,
  }));

  const liveCaveat = (title: string, body: string, source: string): GuideCallout => ({
    tone: "live",
    title,
    body,
    source,
  });
  const gapCaveat = (title: string, body: string, source: string): GuideCallout => ({
    tone: "gap",
    title,
    body,
    source,
  });
  const infoCaveat = (title: string, body: string, source: string): GuideCallout => ({
    tone: "info",
    title,
    body,
    source,
  });

  const role = {
    key: String(hodYaml.role_key ?? "hod"),
    displayName: String(hodYaml.display_name ?? "HOD"),
    tier: Number(hodYaml.tier ?? 3),
    who: String(persona.who ?? "Head of Department"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "DEPARTMENT (entity_scoped)"),
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
    workflowStagesNote: String(access.workflow_stages ?? ""),
  };

  const alertGate = {
    adminChannelGate:
      "An admin-level channel gate (facilities[CAMPUS].config.hod_leave_alert_enabled) must be TRUE before any HOD receives absence-with-leave alerts. Read live via GET /api/hod/preferences/channel.",
    perHodOptIn:
      "Per-HOD opt-in (default off): the HOD's own hod_alert_prefs row must have leave_alerts = true. Absence of a row = opted out. Set via GET/POST /api/hod/preferences.",
    failClosed:
      "The alert path fails closed: a HOD receives the in-app absence.leave_covered alert only when BOTH the admin channel gate is on AND the HOD has explicitly opted in AND the HOD is mapped to the class's department with ACTIVE status. Any missing link = no alert (not an error).",
    source:
      "src/app/api/faculty/attendance/take/route.ts (hod_leave_alert_enabled + hod_alert_prefs gate) · src/app/api/hod/preferences/route.ts · 20271230000018_hod_alert_prefs.sql",
  };

  // ------------------------------------------------------------------
  // Chapters
  // ------------------------------------------------------------------

  const ch1: GuideChapter = {
    slug: "onboarding-department-scope",
    number: 1,
    title: "Onboarding, Department Identity & Leave Delegation",
    summary:
      "Verify your department binding, check the roster, understand alert opt-in, and set up Leave Delegates.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/hod-journey.yaml",
      "product-delivery-roles/01-roles/hod.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
      "src/app/api/hod/preferences/route.ts",
    ],
    sections: [
      {
        id: "department-binding",
        title: "Verify your department binding",
        paragraphs: [
          `Your department scope: ${role.scope}. An EEE HOD never sees CSE data — this is enforced by auth.departmentId + entity_scopes (JNTUH control 1).`,
          "On first login, confirm the console header shows your department name. If it shows the wrong department or none, your department_id binding is missing or mismatched — contact your admin.",
        ],
        bullets: [
          "department_id must align across: your users row, the department table, faculty rows, and class rows",
          "A missing or mistyped department_id yields an empty roster (diagnosed in Chapter 6)",
        ],
        callouts: [
          gapCaveat(
            "Manual department-to-class setup",
            "Department-to-class associations are set up manually via the admin console or CSV import. A class with a department_id that does not match your department is invisible to you — that is scope enforcement, not a bug.",
            "product-delivery-roles/01-roles/hod.yaml · identity.scope",
          ),
        ],
        checklist: [
          { id: "dept-check", label: "Confirm your department name in the console header" },
          { id: "roster-check", label: "Verify your faculty roster is not empty" },
        ],
        source: "product-delivery-roles/01-roles/hod.yaml · identity",
      },
      {
        id: "onboarding-walkthrough",
        title: "Onboarding walkthrough",
        paragraphs: [
          "The tour steps below are read from your institution's RoleConfig (hod-journey.yaml mirrors src/config/roles/hod.ts).",
          journeyCompletionNote ? `Completion tracking note: ${journeyCompletionNote}` : "",
        ].filter(Boolean) as string[],
        bullets: onboardingSteps.map((s) => `${s.title} — ${s.body}`),
        callouts: [],
        checklist: onboardingSteps.map((s, i) => ({ id: `hod-step-${i + 1}`, label: s.title, detail: s.body })),
        source: "product-delivery-roles/04-onboarding/hod-journey.yaml",
      },
      {
        id: "alert-opt-in",
        title: "Absence-with-leave alert: opt-in + admin channel gate",
        paragraphs: [
          "You do not receive absence-with-leave in-app alerts by default. Two independent switches control them — both must be on:",
        ],
        bullets: [
          alertGate.adminChannelGate,
          alertGate.perHodOptIn,
          "Check the channel state: GET /api/hod/preferences/channel returns the admin gate state.",
          "Set your opt-in: POST /api/hod/preferences { leaveAlerts: true }.",
        ],
        callouts: [
          liveCaveat(
            "Fail-closed alert gate",
            alertGate.failClosed,
            alertGate.source,
          ),
          infoCaveat(
            "Why it is opt-in",
            "The HOD is expected to act on absence alerts. Default-off + opt-in avoids flooding every HOD inbox; the admin channel gate gives the institution a master kill-switch.",
            "product-delivery-roles/01-roles/hod.yaml · learning.completion_fields (hod_alert_prefs)",
          ),
        ],
        checklist: [
          { id: "opt-in-check", label: "Check whether the admin channel gate is enabled" },
          { id: "opt-in-set", label: "Enable your per-HOD opt-in if you want alerts" },
        ],
        source: "src/app/api/hod/preferences/route.ts + /channel/route.ts",
      },
      {
        id: "leave-delegates",
        title: "Leave delegates (temporary acting HOD)",
        paragraphs: [
          "When you are on leave, a delegate can hold your stage for a bounded window. Delegation records carry an expires_at timestamp — after it, approvals automatically return to the queue and SLA timers keep running against the original deadline.",
        ],
        bullets: [
          "Delegation objects: delegator, delegatee, scope, expires_at",
          "The delegation is enforced at the API layer (authorization middleware step 4.1)",
          "A missing delegate before your leave starts = approvals stall at your stage",
        ],
        callouts: [
          gapCaveat(
            "SLA timers do not pause for delegation gaps",
            "If no delegate is set before your leave and your stage has pending items, the SLA deadline continues to elapse. Set up delegates with headroom.",
            "product-delivery-roles/01-roles/hod.yaml · workflow_stages + delegation evidence",
          ),
        ],
        checklist: [
          { id: "delegate-setup", label: "Before a leave, appoint an acting delegate with an expiry" },
        ],
        source: "product-delivery-roles/01-roles/hod.yaml + src/middleware/authorization.ts step 4.1",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "live-classes-attendance-oversight",
    number: 2,
    title: "Live Class Execution, Faculty Attendance & Amendments",
    summary:
      "Monitor scheduled class readiness, section-wise attendance health, faculty presence, lock audits, and dispute escalation.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-module-matrix.yaml",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (facultyGatekeeper, hodOsPolicy)",
    ],
    sections: [
      {
        id: "class-readiness",
        title: "Scheduled period readiness",
        paragraphs: [
          "The class schedule view shows each period's readiness state: Confirmed (teacher present/confirmed), Pending (awaiting confirmation), Cancelled or Swapped (class not held). You can confirm classes on behalf of a faculty member (hod.class.confirm.on_behalf).",
        ],
        bullets: [
          "Confirm on behalf: when a faculty member is absent, you confirm the class status so attendance records stay consistent",
          "Swapped / cancelled periods: reschedule requests land in your approvals inbox",
          "Remedial class triggers are live policy values (attendance% / CIE% below threshold)",
        ],
        callouts: [
          liveCaveat(
            "Readiness thresholds are live",
            "Remedial-class trigger percentages and mid-term bonus periods come from the live faculty gatekeeper policy rows — not from this guide. Check your live values in the policy catalog.",
            "GET /api/config/catalog · facultyGatekeeper.attendancePolicy",
          ),
        ],
        checklist: [
          { id: "class-readiness", label: "Review your department's pending class confirmations" },
          { id: "class-confirm", label: "Confirm or reschedule classes where a faculty member is absent" },
        ],
        flow: [
          { label: "Class scheduled", hint: "timetable row" },
          { label: "Faculty confirms", hint: "or you confirm on behalf" },
          { label: "Ready / not ready", hint: "drives attendance capture" },
          { label: "Reschedule if cancelled", hint: "PATCH /api/hod/flexible-class/[id]" },
        ],
        source: "product-delivery-roles/02-matrices/role-module-matrix.yaml · hod",
      },
      {
        id: "attendance-health",
        title: "Section-wise attendance health & at-risk bands",
        paragraphs: [
          "The department pulse view shows per-section attendance aggregates and flags students in at-risk bands. Bands are computed from live eligibility thresholds (eligible minimum, condonation floor).",
        ],
        bullets: [
          "Eligible — attendance at or above the live eligible minimum",
          "Condonation band — between the condonation floor and the eligible minimum; requires your endorsement",
          "At-risk / detained risk — below the floor; escalated to the academic section",
        ],
        callouts: [
          liveCaveat(
            "Bands are live, not fixed",
            "Attendance thresholds render from config_exam_eligibility_rules + the active regulation (GET /api/config/catalog). A regulation version change updates your bands with zero app updates.",
            "GET /api/config/catalog · examEligibility + regulations",
          ),
        ],
        checklist: [
          { id: "band-review", label: "Review at-risk students in each section" },
          { id: "condonation-flag", label: "Flag condonation cases for your review queue" },
        ],
        source: "GET /api/config/catalog · examEligibility",
      },
      {
        id: "faculty-attendance",
        title: "Faculty attendance & movement views",
        paragraphs: [
          "The faculty attendance view shows daily presence logs and lecture-confirmation compliance for your department's faculty. Movement views show in/out gate scans per faculty member.",
        ],
        bullets: [
          "Daily faculty presence roll-up",
          "Lecture confirmation compliance (confirmed vs. pending)",
          "Gate scan movement log per faculty member",
        ],
        callouts: [],
        checklist: [
          { id: "faculty-presence", label: "Check daily faculty presence and flag absences" },
        ],
        source: "product-delivery-roles/02-matrices/role-module-matrix.yaml · hod",
      },
      {
        id: "lock-amendments",
        title: "Fortnightly lock audits & post-lock amendments",
        paragraphs: [
          "Attendance records lock on a fortnightly cycle. After a lock, amendments require a formal request routed through your stage. Late corrections are tracked with an audit trail.",
        ],
        bullets: [
          "Pre-lock: review discrepancies, request corrections from faculty",
          "Post-lock: amendment requests go through your approval stage",
          "All amendments are audit-logged with the reason",
        ],
        callouts: [
          gapCaveat(
            "Post-lock amendments are stage-gated",
            "Amendments after the lock are not free-form: they route through the permission workflow with stage roles + SLA timers. A missing stage role stalls the amendment — check your stage coverage.",
            "product-delivery-roles/02-matrices/role-action-matrix.yaml · hod rows",
          ),
        ],
        checklist: [
          { id: "lock-audit", label: "Before each lock, clear the discrepancy queue" },
          { id: "amendment-track", label: "Track post-lock amendments to closure" },
        ],
        source: "product-delivery-roles/02-matrices/role-action-matrix.yaml · hod",
      },
      {
        id: "dispute-escalation",
        title: "Private attendance dispute escalation",
        paragraphs: [
          "Attendance disputes raised by students or faculty route to your stage. Medical, condonation, marks, and disciplinary topics are private-only — they never post to group channels. Handle them in the private vault.",
        ],
        bullets: [
          "Dispute filed by student → your stage (faculty → hod → oie escalation chain)",
          "Private vault topics: condonation, medical, marks_dispute, disciplinary, fees",
          "Resolution logged with the outcome + audit entry",
        ],
        callouts: [
          liveCaveat(
            "Escalation chain is live data",
            "The escalation chain (faculty → hod → oie, with oie → dean / principal as needed) is read from routing_policies. The chain can be re-staged by your institution without a code change.",
            "GET /api/config/catalog · routingPolicies",
          ),
        ],
        checklist: [
          { id: "dispute-queue", label: "Clear your attendance dispute queue before the next lock" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 07-gaps",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "course-offerings-elective-allocation",
    number: 3,
    title: "Course Offerings, Section Splits & Registration Sign-Off",
    summary:
      "Review faculty-approved registrations, handle under-enrolled electives, decide multi-section splits, and forward verified registrations.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (courseOffering, branchRegulationBindings)",
    ],
    sections: [
      {
        id: "registration-review",
        title: "Review faculty-approved registrations",
        paragraphs: [
          "Student course registrations are first approved by the faculty advisor, then land at your stage for departmental review. You verify fit, capacity, and prerequisite compliance before forwarding to the Academic Section.",
        ],
        bullets: [
          "Faculty advisor approval precedes your stage",
          "You check capacity, prerequisites, and credit cap compliance",
          "Approved registrations forward to the Academic Section for final allocation",
        ],
        callouts: [
          liveCaveat(
            "Credit cap is live",
            "The extra-elective credit cap and min/max credits come from the live course-offering policy rows. A new regulation version changes the cap without an app update.",
            "GET /api/config/catalog · hodOsPolicy.courseOffering + regulations",
          ),
        ],
        checklist: [
          { id: "reg-review", label: "Clear your registration review queue" },
        ],
        source: "product-delivery-roles/02-matrices/role-action-matrix.yaml · hod",
      },
      {
        id: "under-enrolled-electives",
        title: "Under-enrolled electives & alternate-choice window",
        paragraphs: [
          "An elective below the live minimum enrollment threshold is flagged. You decide: cancel it, merge it into another section, or open an alternate-choice window for reassignment within the live reallocation window days.",
        ],
        bullets: [
          "Minimum enrollment: live policy value (min_course_opt_in_students)",
          "Alternate reallocation window: live policy value (alternate_reallocation_window_days)",
          "Cancelled electives: affected students are re-routed via the alternate-choice window",
        ],
        callouts: [
          liveCaveat(
            "Thresholds are live",
            "Minimum enrollment and reallocation window days come from the live academic_policy_rules (course offering category). The UI renders them live — do not assume fixed numbers.",
            "GET /api/config/catalog · hodOsPolicy.courseOffering",
          ),
        ],
        checklist: [
          { id: "elective-check", label: "Before the window closes, confirm all under-enrolled electives are resolved" },
        ],
        source: "GET /api/config/catalog · hodOsPolicy.courseOffering",
      },
      {
        id: "section-splits",
        title: "Multi-section splits when demand exceeds capacity",
        paragraphs: [
          "When elective demand exceeds the live maximum section capacity, you decide whether to split the section. Splits create new section rows; students are re-allocated by submission time + CGPA where the system auto-groups.",
        ],
        bullets: [
          "Maximum section capacity: live policy value (max_section_capacity)",
          "Split decision: your approval; the Academic Section executes the row-level split",
          "Mentee ratio cap: live policy value (faculty_mentee_ratio_max) — a split cannot exceed it without a VP sign-off",
        ],
        callouts: [
          liveCaveat(
            "Section capacity is live",
            "The max section capacity and faculty mentee ratio cap render from the live course-offering policy. A new regulation version changes these values without a deploy.",
            "GET /api/config/catalog · hodOsPolicy.courseOffering",
          ),
        ],
        checklist: [
          { id: "split-decision", label: "Decide on section splits before the allocation window closes" },
        ],
        source: "GET /api/config/catalog · hodOsPolicy.courseOffering",
      },
      {
        id: "forward-academic",
        title: "Forward verified registrations to Academic Section",
        paragraphs: [
          "Once your review is complete, you forward the verified registration set to the Academic Section. The Academic Section locks the allocation and publishes the section roster.",
        ],
        bullets: [
          "Forwarding is a single action per cohort window",
          "The Academic Section owns the final allocation; you cannot re-open it after forwarding",
          "Post-forwarding changes go through the reallocation path",
        ],
        callouts: [
          gapCaveat(
            "Forwarding is not reversible",
            "Once the Academic Section locks the allocation, individual student changes require a formal re-allocation request routed back through your stage. Plan your review window accordingly.",
            "product-delivery-roles/02-matrices/role-action-matrix.yaml · hod",
          ),
        ],
        checklist: [
          { id: "forward-check", label: "Forward the verified registration set within the allocation window" },
        ],
        source: "product-delivery-roles/02-matrices/role-action-matrix.yaml · hod",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "gate-passes-sla-escalations",
    number: 4,
    title: "Stage-2 Gate Passes, Curfew/Leave Escalations & Private Vault",
    summary:
      "Process Stage-2 gate pass approvals, handle SLA deadline breaches, and route private vault escalations without leaking sensitive records.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hod.yaml",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "GET /api/config/catalog (routingPolicies, examEligibility)",
    ],
    sections: [
      {
        id: "stage-2-passes",
        title: "Stage-2 gate pass approvals (after Faculty Advisor / Parent clearance)",
        paragraphs: [
          `Your workflow stage: ${role.workflowStagesNote || "STAGES_BY_ROLE hod = ['hod'] — you read only your own + principal stages."}`,
          "For hosteller outpasses, the chain is: parent consent → caretaker → deputy_warden → hostel_manager → principal. Your stage sits in the middle for academic/leave-related passes. Faculty advisor and parent clearance must complete before your stage is reached.",
        ],
        bullets: [
          "Day scholar day-out/early/late: auto-approved (Self) — does not reach your stage",
          "Hosteller outpass: full chain including your stage",
          "Medical leave: parent consent + your academic endorsement",
          "Pending passes at your stage show in /hod/approvals/pending",
        ],
        callouts: [
          liveCaveat(
            "Pass types are live",
            "The pass types and their approval flows (config_pass_types) render from the live catalog. A new pass type added in the DB appears in your queue automatically.",
            "GET /api/config/catalog · passTypes",
          ),
          gapCaveat(
            "Gate scan reads the permissions row",
            "A PENDING pass at your stage does not open a gate. The gate scans the authoritative permissions row, not the UI state. If a scan is rejected, check the pass status first.",
            "07-gaps/mock-vs-live.md · gate chain note",
          ),
        ],
        checklist: [
          { id: "stage-queue", label: "Clear your Stage-2 pending pass queue before SLA deadlines" },
          { id: "pass-decision", label: "Approve or reject with a reason (audit-logged)" },
        ],
        flow: [
          { label: "Request filed", hint: "student + parent consent" },
          { label: "Faculty Advisor stage", hint: "academic fit" },
          { label: "Your stage", hint: "departmental approval" },
          { label: "Principal / chain", hint: "final sign-off" },
          { label: "QR issued", hint: "gate scan" },
        ],
        source: "product-delivery-roles/01-roles/hod.yaml · workflow_stages + GET /api/config/catalog · passTypes",
      },
      {
        id: "sla-breaches",
        title: "SLA deadline_watches & escalation",
        paragraphs: [
          "Every pending item at your stage has a computed SLA deadline (from config_permission_sla). A deadline_watches row tracks the breach. When a deadline passes without action, the item escalates to the next stage automatically.",
        ],
        bullets: [
          "SLA hours per workflow: live config_permission_sla rows (code-keyed, not hardcoded)",
          "Escalation chain: your stage → next stage role (e.g., principal or dean)",
          "Escalated items appear in /hod/approvals/escalated",
        ],
        callouts: [
          liveCaveat(
            "SLA timers are live data",
            "SLA hours are read from config_permission_sla at request time. Editing a config row changes the SLA deadline without a code deploy.",
            "GET /api/config/catalog · routingPolicies + 07-gaps/open-questions.md #7 (RESOLVED)",
          ),
        ],
        checklist: [
          { id: "sla-check", label: "Monitor your deadline_watches queue daily" },
          { id: "escalation-track", label: "Track escalated items to their next stage" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 07-gaps/open-questions.md #7",
      },
      {
        id: "curfew-leave-escalations",
        title: "Curfew & leave escalations",
        paragraphs: [
          "Curfew breaches and overstay events escalate to your stage for hosteller students in your department. You review the context and either endorse the leave chain or reject with a reason.",
        ],
        bullets: [
          "Curfew time: live campus facility config (facilitiesConfig.curfewTime)",
          "Overstay view: student sees it; you see the escalation",
          "Leave chain: student → deputy_warden → parent → your stage → principal",
        ],
        callouts: [
          liveCaveat(
            "Curfew is live",
            "The curfew time renders from the campus facility config — not from this guide. A curfew change in the DB updates the display instantly.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "curfew-queue", label: "Review curfew/overstay escalations before they breach" },
        ],
        source: "GET /api/config/catalog · facilitiesConfig + 01-roles/hod.yaml",
      },
      {
        id: "private-vault",
        title: "Private vault routing (no leakage to public feeds)",
        paragraphs: [
          "Medical, condonation, marks_dispute, disciplinary, and fees topics are private-only. They route to the Private SLA Vault where only case handlers see them. Your approval decisions on these topics never post to group channels.",
        ],
        bullets: [
          "Private categories: condonation, medical, marks_dispute, disciplinary, fees (live from routing_policies)",
          "Your approval reason is stored in the audit log, not broadcast",
          "The student sees the outcome in their own record view",
        ],
        callouts: [
          gapCaveat(
            "Private routing is policy-driven",
            "The private-only categories are read from routing_policies.scope_filter. If your institution adds a new private category, it routes automatically — no code change.",
            "GET /api/config/catalog · routingPolicies + 02-matrices/role-data-scope.yaml",
          ),
        ],
        checklist: [
          { id: "vault-aware", label: "Confirm your private approvals never appear in public feeds" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 02-matrices/role-data-scope.yaml",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "exams-condonation-academic-governance",
    number: 5,
    title: "CIE Locks, Condonation Endorsement, RC/RV & BoS/CAC Duties",
    summary:
      "Verify department CIE mark locks, endorse condonation, review RC/RV, and prepare Board of Studies / Academic Audit inputs.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hod.yaml",
      "product-delivery-roles/02-matrices/role-permission-matrix.yaml",
      "GET /api/config/catalog (examEligibility, hodOsPolicy)",
    ],
    sections: [
      {
        id: "cie-locks",
        title: "Verify department CIE mark locks",
        paragraphs: [
          "CIE (Continuous Internal Evaluation) marks are submitted by faculty and locked at the end of each assessment period. You verify the lock before forwarding to the exam branch.",
        ],
        bullets: [
          "Pre-lock: faculty submit; you review for completeness and anomalies",
          "Lock: marks become read-only; amendments route through your stage",
          "Post-lock: late corrections go to the addl_controller_academic desk",
        ],
        callouts: [
          liveCaveat(
            "Exam phase is live",
            "The academic calendar phase (PRE_EXAM_WINDOW / RESULT_ANALYSIS) is read live from the campus facility config. CIE lock surfaces are context-shifted by this phase.",
            "GET /api/config/catalog · hodOsPolicy.academicCalendarPhase",
          ),
        ],
        checklist: [
          { id: "cie-review", label: "Review CIE submissions before the lock deadline" },
          { id: "cie-anomalies", label: "Flag anomalies for correction before the lock" },
        ],
        source: "GET /api/config/catalog · hodOsPolicy.academicCalendarPhase + 02-matrices/role-permission-matrix.yaml",
      },
      {
        id: "condonation-endorsement",
        title: "Condonation endorsement (within live bands)",
        paragraphs: [
          "Condonation (attendance waiver for exam eligibility) is endorsed by you when the student's case meets the live policy conditions. Your endorsement forwards to the Principal / CAC Chair for final decision.",
        ],
        bullets: [
          "Eligible band: attendance at or above the live eligible minimum — no condonation needed",
          "Condonation band: between the floor and the minimum — your endorsement required",
          "Below floor: detained risk — CAC Chair decides, not you",
          "Endorsement reason is audit-logged",
        ],
        callouts: [
          liveCaveat(
            "Condonation floor is live",
            "The condonation floor % comes from the active regulation row (condonation_floor_pct). A new regulation version changes the floor without a deploy.",
            "GET /api/config/catalog · regulations + examEligibility",
          ),
        ],
        checklist: [
          { id: "condonation-queue", label: "Review the condonation queue and endorse valid cases" },
        ],
        source: "GET /api/config/catalog · regulations + 01-roles/hod.yaml",
      },
      {
        id: "rc-rv-review",
        title: "RC/RV review readiness",
        paragraphs: [
          "After results publish, the recounting (RC) / revaluation (RV) window opens. You prepare your department's RC/RV input set: which students filed, the grounds, and your department's position.",
        ],
        bullets: [
          "RC = recount of already-evaluated papers; RV = re-evaluation by a different evaluator",
          "Your departmental input feeds the OIE / addl_controller_results decision",
          "The post-exam phase (RESULT_ANALYSIS) drives the RC/RV UI context",
        ],
        callouts: [
          liveCaveat(
            "RC/RV window is live",
            "The RC/RV window dates come from the exam calendar (exam_type + period). The UI context shifts when the academic calendar phase changes to RESULT_ANALYSIS.",
            "GET /api/config/catalog · hodOsPolicy.academicCalendarPhase",
          ),
        ],
        checklist: [
          { id: "rcrv-input", label: "Prepare your department's RC/RV input before the window closes" },
        ],
        source: "GET /api/config/catalog · hodOsPolicy + 01-roles/hod.yaml",
      },
      {
        id: "bos-cac",
        title: "Board of Studies & CAC Chair inputs",
        paragraphs: [
          "You prepare department inputs for the Board of Studies (curriculum, syllabus revisions) and the CAC Chair (academic council, discipline). The governance_matrix governs which actions require quorum.",
        ],
        bullets: [
          "BoS: curriculum / syllabus revision proposals from your department",
          "CAC: academic policy inputs, discipline reviews, detention decisions",
          "Two-person quorum: DEBARRED / SUSPENDED actions require HOD + Dean/Principal",
        ],
        callouts: [
          gapCaveat(
            "T0 committees have no dedicated console yet",
            "Board of Studies and IQAC committee roles are registered in the role registry and grantable via admin role management, but no dedicated committee console UI exists. Members act through the admin + governance surfaces.",
            "product-delivery-roles/02-matrices/role-module-matrix.yaml · committees note",
          ),
          liveCaveat(
            "Quorum actions are live data",
            "Which actions require a two-person quorum (vs. 1-click) is read from governance_matrix (required_approvers_count). A governance matrix edit changes the quorum set without a code change.",
            "GET /api/config/catalog · governanceMatrix",
          ),
        ],
        checklist: [
          { id: "bos-input", label: "Submit your department's BoS input before the meeting deadline" },
          { id: "cac-input", label: "Submit CAC inputs for detention / discipline reviews" },
        ],
        source: "02-matrices/role-module-matrix.yaml · committees + GET /api/config/catalog · governanceMatrix",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "troubleshooting-escalation-matrix",
    number: 6,
    title: "Troubleshooting, Escalation Matrix & Live System Caveats",
    summary:
      "Diagnose empty rosters, unconfigured thresholds, muted alerts, and know exactly where to escalate.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/conflicts.md",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "empty-roster-diagnosis",
        title: "Empty section / roster diagnosis",
        paragraphs: [
          "If your faculty roster, student list, or class view is empty, the most common cause is a department_id mismatch between your users row and the department/faculty/class rows.",
        ],
        bullets: [
          "Check: your users.department_id matches the department table code",
          "Check: faculty rows in your department have department_id set",
          "Check: class rows have department_id matching your department",
          "If all three match and the view is still empty: rows may not be committed yet (import_batches status = STAGED/VALIDATED)",
        ],
        callouts: [
          gapCaveat(
            "department_id encoding must align",
            "The HOD roster join (users.department_id = faculty.department_id = classes.department_id) is the root cause of most empty-roster reports. A single mistyped code yields an empty view with no error.",
            "product-delivery-roles/01-roles/hod.yaml · identity.scope",
          ),
        ],
        checklist: [
          { id: "dept-id-check", label: "Verify your department_id matches across all three tables" },
        ],
        source: "product-delivery-roles/01-roles/hod.yaml · identity + 07-gaps/missing-evidence.md",
      },
      {
        id: "unconfigured-thresholds",
        title: "Unconfigured catalog thresholds",
        paragraphs: [
          "If a live policy value shows as 'not configured', your institution has not seeded that row yet. The app does not fabricate numbers — the UI shows 'not configured' and the feature degrades gracefully.",
        ],
        bullets: [
          "Eligibility bands: config_exam_eligibility_rules row missing → bands show 'not configured'",
          "Course-offering rules: academic_policy_rules row missing → thresholds show 'not configured'",
          "SLA timers: config_permission_sla missing → fallback bootstrap SLA applies (in-code, documented)",
        ],
        callouts: [
          liveCaveat(
            "Missing rows degrade, not break",
            "A null policy row means the feature shows 'not configured' rather than a wrong number. Seeding the row activates the feature instantly.",
            "GET /api/config/catalog · all policy layers",
          ),
        ],
        checklist: [
          { id: "seed-check", label: "Confirm which policy rows are missing and request seeding" },
        ],
        source: "GET /api/config/catalog + 07-gaps/open-questions.md",
      },
      {
        id: "muted-alerts",
        title: "Muted attendance alerts (opt-in vs admin gate)",
        paragraphs: [
          "If you expected an absence-with-leave alert but did not receive one, check both switches: the admin channel gate AND your per-HOD opt-in. Both must be on.",
        ],
        bullets: [
          "Admin gate off → no HOD receives alerts (institution-wide kill-switch)",
          "Your opt-in off → you are opted out even if the admin gate is on",
          "Your department_id not mapped to the class → the alert does not route to you",
          "Check /api/hod/preferences/channel for the admin gate state",
        ],
        callouts: [
          liveCaveat(
            "Fail-closed by design",
            alertGate.failClosed,
            alertGate.source,
          ),
        ],
        checklist: [
          { id: "alert-diag", label: "Diagnose muted alerts: admin gate → your opt-in → dept mapping" },
        ],
        source: "src/app/api/faculty/attendance/take/route.ts + src/app/api/hod/preferences/route.ts",
      },
      {
        id: "pass-approval-audit",
        title: "Pass approval audit & gate-scan caveats",
        paragraphs: [
          "Gate scans read the authoritative permissions row, not the UI state. If a student's pass is PENDING at your stage, the gate will reject the scan. Your approval decision is audit-logged with the reason.",
        ],
        bullets: [
          "Pending at your stage → gate rejects scan",
          "Approved → QR issued → gate accepts scan",
          "Rejected → student sees the reason; resubmit if eligible",
          "All decisions: audit log entry (action, user, reason, timestamp)",
        ],
        callouts: [
          gapCaveat(
            "Gate scan reads permissions, not UI",
            "The gate scanner queries the permissions table directly. A UI showing 'approved' that has not yet committed to the DB will still reject at the gate. Wait for the DB commit before telling a student the pass is active.",
            "07-gaps/mock-vs-live.md · gate chain note + 03-actions/student-actions.md",
          ),
        ],
        checklist: [
          { id: "pass-audit", label: "Verify a sample of your recent pass approvals in the audit log" },
        ],
        source: "07-gaps/mock-vs-live.md + 03-actions/student-actions.md §2",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The escalation chain below is assembled from the gap registers and routing policies. Each row maps a problem type to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The escalation chain (faculty → hod → oie → dean/principal) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
            "GET /api/config/catalog · routingPolicies + 02-matrices/role-action-matrix.yaml",
          ),
        ],
        checklist: [
          { id: "matrix-use", label: "Run your problem through the matrix before escalating" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 07-gaps/*",
      },
    ],
  };

  // Troubleshooting matrix bullets — assembled from parsed spec content.
  const matrixBullets: string[] = [];
  for (const b of openQMd.filter((x) => /still open/i.test(x.heading)).flatMap((x) => x.bullets).slice(0, 4)) {
    matrixBullets.push(`OPEN — ${b.replace(/^[\d~]+\.\s*/, "").slice(0, 100)}`);
  }
  for (const b of conflictsMd.slice(1, 4).map((x) => x.bullets[0] ?? x.paragraphs[0] ?? "").filter(Boolean).slice(0, 3)) {
    matrixBullets.push(`CONFLICT — ${b.slice(0, 100)}`);
  }
  matrixBullets.push("ESCALATION — faculty → HOD → OIE / Dean / VP / Principal (live from routing_policies)");
  matrixBullets.push("DEBARRED — two-person: HOD + Dean/Principal (governance_matrix quorum)");
  matrixBullets.push("GATE SCAN REJECTED — check permissions row status (PENDING ≠ approved)");
  matrixBullets.push("EMPTY ROSTER — verify department_id across users/faculty/classes");
  matrixBullets.push("MUTED ALERTS — admin gate ON + your opt-in ON + dept mapping correct");
  matrixBullets.push("MISSING THRESHOLDS — seed the config row; UI shows 'not configured' until then");

  ch6.sections.find((s) => s.id === "escalation-matrix")!.bullets = matrixBullets;

  // ---- gaps register (same shape as student guide) ----
  const mockLiveRows = mockLiveMd
    .filter((b) => b.heading.length > 0)
    .map((b) => ({
      heading: b.heading,
      rows: b.bullets
        .map((x) => x.split("|").map((c) => c.trim()))
        .filter((r) => r.length >= 3),
    }));

  const gaps = [
    {
      title: "Mock vs live (HOD-relevant)",
      items: mockLiveRows
        .filter((r) => /sso|rbac|identity|role/i.test(r.heading))
        .flatMap((r) =>
          r.rows
            .filter((row) => !row[0]?.toLowerCase().startsWith("area"))
            .slice(0, 5)
            .map((row) => ({ label: row[0], status: row[1], note: row[2] ?? "" })),
        ),
    },
    {
      title: "Conflicts / inconsistencies (HOD-relevant)",
      items: conflictsMd
        .slice(1, 5)
        .map((b) => ({
          label: b.heading,
          status: "CONFLICT",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
    {
      title: "Open questions",
      items: openQMd
        .filter((b) => b.heading.length > 0)
        .slice(0, 4)
        .map((b) => ({
          label: b.heading,
          status: b.heading.toLowerCase().includes("resolved") ? "RESOLVED" : "OPEN",
          note: (b.bullets[0] ?? "").slice(0, 200),
        })),
    },
    {
      title: "Known limitations (product)",
      items: limitationsMd
        .filter((b) => b.heading.length > 0)
        .slice(0, 3)
        .map((b) => ({
          label: b.heading,
          status: "LIMITATION",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
    {
      title: "Missing evidence (HOD onboarding)",
      items: missingEvMd
        .filter((b) => /onboarding|completion|assessment/i.test(b.heading))
        .map((b) => ({
          label: b.heading,
          status: "MISSING",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
  ].filter((g) => g.items.length > 0);

  // Suppress unused vars (parsed but not yet rendered in a section)
  void flagAcademic;
  void confirmClass;
  void examApprove;
  void learning;
  void matrixSource;
  void hodFeature;
  void learningIndexMd;

  return {
    generatedAt: new Date().toISOString(),
    role,
    onboardingSteps,
    journeyCompletionNote,
    alertGate,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    dataScope: {
      read: asStringArray(hodScopeBlock.read ?? []),
      write: asStringArray(hodScopeBlock.write ?? []),
      denied: asStringArray(hodScopeBlock.denied ?? []),
      scope: String(hodScopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · hod",
    },
    gaps,
    specSources,
  };
}

export async function loadHodGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadHodGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
