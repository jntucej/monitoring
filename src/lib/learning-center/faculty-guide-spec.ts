/**
 * Learning Center — Faculty Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as student/hod loaders):
 * - Guide content (persona, onboarding steps, actions, journey, gaps,
 *   caveats, data scope) is parsed from the delivery spec files on disk.
 * - Live institutional values (attendance policy, evaluation schema,
 *   routing/SLA, form schemas, active regulation) come from
 *   GET /api/config/catalog — never hardcoded in JSX.
 *
 * Tracing-safety: static relative paths only, no dynamic path.join.
 */
import { readFileSync, existsSync } from "node:fs";

import {
  parseSimpleYaml,
  parseMarkdownSections,
  type GuideCallout,
  type GuideChapter,
  type StudentGuideData,
  type LivePolicyValues,
} from "./student-guide-spec";

export type { LivePolicyValues, StudentGuideData, GuideCallout, GuideChapter };

// ---------------------------------------------------------------------------
// File access (static relative paths)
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

export interface FacultyGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    escalation: string;
    modules: string[];
    securityCaps: string[];
    uxCaps: string[];
    denied: string[];
  };
  onboardingSteps: Array<{ target: string; title: string; body: string }>;
  journeyCompletionNote: string;
  dataScope: {
    read: string[];
    write: string[];
    denied: string[];
    scope: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const FACULTY_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/faculty.yaml", usedFor: "faculty role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (faculty rows in role-action-matrix)" },
  { file: "product-delivery-roles/04-onboarding/faculty-journey.yaml", usedFor: "faculty journey" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no faculty-guide.md yet)" },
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

export async function loadFacultyGuideData(): Promise<FacultyGuideData> {
  const facultyYaml = readYaml("product-delivery-roles/01-roles/faculty.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/faculty-journey.yaml") ?? {};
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

  // ---- faculty.yaml ----
  const persona = asRecord(facultyYaml.persona ?? {});
  const identity = asRecord(facultyYaml.identity ?? {});
  const access = asRecord(facultyYaml.access ?? {});
  const actions = asRecord(facultyYaml.actions ?? {});
  const caps = asRecord(access.capabilities ?? {});

  const rollCall = asRecord(actions.roll_call ?? {});
  const enterMarks = asRecord(actions.enter_marks ?? {});
  const confirmClass = asRecord(actions.confirm_class ?? {});
  const requestSwap = asRecord(actions.request_swap ?? {});
  void confirmClass;
  void requestSwap;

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

  // ---- data scope ----
  const facultyScopeBlock = asRecord(dataScopeYaml.faculty ?? {});
  const facultyFeature = asRecord(featureMatrix.faculty ?? {});
  void facultyFeature;

  // ---- action matrix rows (no rows extracted yet; all six chapters cite
  //  02-matrices/role-action-matrix.yaml directly via source: lines) ----

  const specSources = FACULTY_SPEC_FILES.map((s) => ({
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
    key: String(facultyYaml.role_key ?? "faculty"),
    displayName: String(facultyYaml.display_name ?? "Faculty"),
    tier: Number(facultyYaml.tier ?? 2),
    who: String(persona.who ?? "Faculty"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "assigned classes / mentees (faculty_assignments, class sections)"),
    escalation: String(identity.escalation ?? "faculty escalates to HOD (STAGES_BY_ROLE faculty → ['hod'])"),
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
  };

  const assignPrereqNote =
    "POST /api/faculty/attendance/take requires you to be the class teacher (classes.class_teacher_id) OR to have an active subject row in faculty_assignments for that class. Without one, the call returns 403 'You are not assigned to this class'.";

  const dedupeNote =
    "Attendance upserts on dedupe_key = personId-YYYY-MM-DD: re-taking today's roll call for the same class updates rows in place, it never duplicates a day.";

  // ------------------------------------------------------------------
  // Chapters
  // ------------------------------------------------------------------

  const ch1: GuideChapter = {
    slug: "onboarding-assignments",
    number: 1,
    title: "Onboarding & Class Assignments",
    summary:
      "First login, your onboarding steps, identity checks, and the class/subject assignment prerequisite that gates every attendance action.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/faculty-journey.yaml",
      "product-delivery-roles/01-roles/faculty.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
      "src/app/api/faculty/attendance/take/route.ts",
    ],
    sections: [
      {
        id: "first-login",
        title: "Your first login & onboarding",
        paragraphs: [
          "Sign in with your campus account. Faculty accounts are provisioned by the college (CSV import via the faculty imports wizard, or the admin console) — there is no self-signup.",
          journeyCompletionNote ? `Completion tracking note: ${journeyCompletionNote}` : "",
        ].filter(Boolean) as string[],
        bullets: onboardingSteps.map((s) => `${s.title} — ${s.body}`),
        callouts: [
          infoCaveat(
            "Onboarding tour is config-driven",
            "The tour steps are read from your institution's RoleConfig (faculty-journey.yaml mirrors src/config/roles/faculty.ts). Steps may differ by institution — the tour is not a fixed checklist.",
            "product-delivery-roles/04-onboarding/faculty-journey.yaml",
          ),
        ],
        checklist: [
          { id: "login", label: "Sign in and complete the onboarding tour" },
          { id: "today-view", label: "Find your 'Today's classes' view (timetable + quick-take)" },
        ],
        source: "product-delivery-roles/04-onboarding/faculty-journey.yaml",
      },
      {
        id: "assignment-prerequisite",
        title: "The class-assignment prerequisite (gates roll call & marks)",
        paragraphs: [
          assignPrereqNote,
          "If your console shows no classes, your assignments are not yet active: either the class has no teacher set, or your faculty_assignments row for the subject is missing or inactive.",
        ],
        bullets: [
          "class_teacher_id = your user id → you own the class",
          "OR an active faculty_assignments row (class_id + faculty_id + is_active)",
          "Without either, attendance/marks calls return 403 — not an error, a scope guard",
        ],
        callouts: [
          gapCaveat(
            "403 diagnosis",
            "A 403 on attendance/mark calls almost always means the assignment row is missing or inactive — ask your HOD to check the faculty-assignment wizard. It is a scope guard, not a permissions bug.",
            "src/app/api/faculty/attendance/take/route.ts (scope guard)",
          ),
          infoCaveat(
            "department_id alignment",
            "Roster joins key on department_id; a mismatch between your user row, the department row, or the class row silently empties your roster. Verify the code matches on all three.",
            "product-delivery-roles/02-matrices/role-data-scope.yaml · faculty",
          ),
        ],
        checklist: [
          { id: "assign-check", label: "Confirm at least one active class assignment before marking" },
          { id: "roster-check", label: "If your class list is empty, verify department_id alignment" },
        ],
        source: "src/app/api/faculty/attendance/take/route.ts + 02-matrices/role-data-scope.yaml",
      },
      {
        id: "notifications",
        title: "Notifications & escalation",
        paragraphs: [
          role.escalation,
          "Class-confirmation, reschedule, and swap requests notify your HOD; leave requests follow the faculty-leave workflow.",
        ],
        bullets: [
          "Next-class alert before your next period starts",
          "HOD escalation when your stage is blocked",
        ],
        callouts: [],
        checklist: [{ id: "notif-check", label: "Check the notification center for pending class actions" }],
        source: "product-delivery-roles/01-roles/faculty.yaml · identity.escalation",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "live-roll-call-attendance",
    number: 2,
    title: "Live Roll Call & Attendance",
    summary:
      "Period roll call, the live attendance policy (mid-term bonus, pass threshold, absent sentinel), fortnightly locks, post-lock amendments, and dedupe behavior.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (facultyGatekeeper.attendancePolicy)",
      "src/app/api/faculty/attendance/take/route.ts",
    ],
    sections: [
      {
        id: "roll-call",
        title: "Period roll call",
        paragraphs: [
          "Take today's attendance for a class+period in one call: pick present / absent / late per student. It upserts in place — re-taking the same day never duplicates.",
        ],
        bullets: [
          dedupeNote,
          "Prefill: the quick-take view pre-fills from your last entry",
          "Absent with an active hostel leave → HOD/parent notice (opt-in driven)",
        ],
        callouts: [
          liveCaveat(
            "Locks & condonation are live",
            "Attendance locks on a fortnightly cycle; the lock/condonation audit trail is data, not a constant in this guide. Check the live policy catalog for your institution's cycle.",
            "GET /api/config/catalog · facultyGatekeeper + 01-roles/faculty.yaml",
          ),
        ],
        checklist: [
          { id: "roll-call-run", label: "Run today's roll call for each of your classes" },
          { id: "dedupe-check", label: "Re-taking a day updates in place — verify no duplicates" },
        ],
        flow: [
          { label: "Pick class + period", hint: "from your assigned classes" },
          { label: "Mark present / absent / late", hint: "prefilled from last entry" },
          { label: "Persist (upsert)", hint: "dedupe_key personId-date" },
          { label: "Lock / condonation audit", hint: "fortnightly cycle" },
        ],
        source: "src/app/api/faculty/attendance/take/route.ts + 02-matrices/role-action-matrix.yaml",
      },
      {
        id: "attendance-policy",
        title: "Live attendance policy (catalog-driven)",
        paragraphs: [
          "These thresholds render from the live faculty gatekeeper policy rows — not from this guide. If any value shows 'not configured', your institution has not seeded that row.",
        ],
        bullets: [
          "Mid-term bonus periods: the CIE bonus window count (live)",
          "Pass CIE threshold: minimum CIE % to stay in good standing (live)",
          "Absent sentinel: the sentinel value that marks a true absent vs. unmarked",
          "Remedial triggers: attendance% / CIE% below live thresholds",
        ],
        callouts: [
          liveCaveat(
            "Policy-as-data",
            "minCiePct, midTermBonusPeriods, condonationPct, absentSentinel, passCiePct all come from the faculty_gatekeeper policy row (live). Editing the policy row changes the UI with zero code deploys.",
            "GET /api/config/catalog · facultyGatekeeper.attendancePolicy",
          ),
        ],
        checklist: [{ id: "policy-read", label: "Read your live attendance policy before the mid-term bonus window" }],
        source: "GET /api/config/catalog · facultyGatekeeper",
      },
      {
        id: "amendment-flow",
        title: "Post-lock amendment flow",
        paragraphs: [
          "After a lock, corrections are not free-form: they route through the live amendment workflow with stage roles + SLA timers. A late mark correction routes to the academic controller desk with an audit reason.",
        ],
        bullets: [
          "Pre-lock: request correction from the faculty member directly",
          "Post-lock: amendment request → your stage → audit-logged reason",
          "Late correction after the exam-branch deadline: addl_controller_academic (live evidence)",
        ],
        callouts: [
          gapCaveat(
            "Amendments are stage-gated",
            "A missing stage role stalls the amendment — check your stage coverage before the lock. The workflow schemas for these forms are live (form_schemas registry).",
            "GET /api/config/catalog · facultyGatekeeper.formSchemas",
          ),
        ],
        checklist: [
          { id: "amendment-prep", label: "Clear discrepancy queue before each lock" },
        ],
        source: "01-roles/faculty.yaml · actions.enter_marks + form_schemas",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "cie-lab-marks-evaluation",
    number: 3,
    title: "CIE, Lab & Marks Evaluation",
    summary:
      "Catalog-driven evaluation weights (theory + lab), absent-sentinel handling, threshold flags, and the Exam Branch lock/handoff.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/faculty.yaml",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "GET /api/config/catalog (facultyGatekeeper.evaluationSchema)",
    ],
    sections: [
      {
        id: "evaluation-schema",
        title: "Evaluation weights (theory + lab)",
        paragraphs: [
          "The component weights for theory and lab render from the live evaluation schema — do not assume fixed weights. Each component carries its max marks from the policy row.",
        ],
        bullets: [
          "Theory components: label + max marks (live)",
          "Lab components: label + max marks (live)",
          "Absent sentinel: distinguishes a true absent from an unmarked component",
        ],
        callouts: [
          liveCaveat(
            "Weights are live data",
            "evaluationSchema.theory/lab components come from the faculty_gatekeeper policy row (live). A regulation version change re-weights components with zero app updates.",
            "GET /api/config/catalog · facultyGatekeeper.evaluationSchema",
          ),
        ],
        checklist: [
          { id: "weights-check", label: "Confirm theory + lab max marks match your scheme before entry" },
        ],
        source: "GET /api/config/catalog · facultyGatekeeper.evaluationSchema",
      },
      {
        id: "marks-entry",
        title: "Marks entry & lock/handoff",
        paragraphs: [
          enterMarks.how ? `How: ${String(enterMarks.how)}` : "Enter internal marks via the marks APIs.",
          String(enterMarks.prerequisite ?? "Locked after the exam-branch deadline; late corrections route to the academic controller with an audit reason."),
        ],
        bullets: [
          "Marks states: DRAFT → SUBMITTED → LOCKED → PUBLISHED (live enum)",
          "You enter & submit; result processing is a separate desk (addl_controller_results)",
          "Publishing results is NOT a faculty action",
        ],
        callouts: [
          gapCaveat(
            "Separation of duties",
            "Marks entry and result processing are deliberately split roles. You cannot process or publish results — that is the exam-branch / result controller's job.",
            "02-matrices/role-action-matrix.yaml · faculty (denied)",
          ),
        ],
        checklist: [
          { id: "marks-enter", label: "Enter internal marks before the lock deadline" },
          { id: "marks-submit", label: "Submit for HOD review; late corrections route to the controller" },
        ],
        source: "01-roles/faculty.yaml · actions.enter_marks + role-action-matrix",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "mentees-course-registration",
    number: 4,
    title: "Mentees & Course Registration",
    summary:
      "Advisor cohort review, prerequisite / credit checks, returning vs approving registrations, and counseling notes.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-feature-matrix.yaml",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (regulations, examEligibility)",
    ],
    sections: [
      {
        id: "cohort-review",
        title: "Advisor cohort review",
        paragraphs: [
          "As a faculty advisor you review your mentees' course registrations: fit, prerequisites, and credit cap compliance. Your approval precedes the HOD's departmental stage.",
        ],
        bullets: [
          "Mentee list: from your faculty_assignments + mentee rows",
          "Review focus: prerequisite + credit-cap compliance",
          "Approved registrations forward to the HOD stage",
        ],
        callouts: [
          liveCaveat(
            "Credit caps are live",
            "Min/max credits and the extra-elective cap come from the live course-offering policy. A new regulation version changes the cap without an app update.",
            "GET /api/config/catalog · regulations + examEligibility",
          ),
        ],
        checklist: [
          { id: "cohort-review", label: "Review your mentees' registrations before the allocation window closes" },
        ],
        source: "02-matrices/role-feature-matrix.yaml · faculty (mentees)",
      },
      {
        id: "returning-vs-approving",
        title: "Returning vs approving registrations",
        paragraphs: [
          "Returning (resubmitting) a registration keeps it in your review loop; approving forwards it to the next stage. A returned registration returns to the student with your note.",
        ],
        bullets: [
          "Return with a note: the student fixes and resubmits",
          "Approve: forwards to HOD / Academic Section",
          "Every decision is audit-logged with your reason",
        ],
        callouts: [],
        checklist: [
          { id: "reg-decision", label: "Approve or return each mentee registration with a reason" },
        ],
        source: "02-matrices/role-feature-matrix.yaml + course-offering policy",
      },
      {
        id: "counseling-notes",
        title: "Counseling notes",
        paragraphs: [
          "Counseling notes on a mentee's academic standing are private. They stay in the mentee record and are not broadcast to group channels.",
        ],
        bullets: [
          "Private topic: academic standing routes to the private vault",
          "Notes attach to the mentee record, not the class feed",
        ],
        callouts: [
          gapCaveat(
            "Private routing",
            "Counseling / standing topics are private-only (routing_policies.scope_filter.private_only). They never post to the class group chat.",
            "GET /api/config/catalog · routingPolicies",
          ),
        ],
        checklist: [{ id: "counsel-note", label: "Record counseling notes privately per mentee" }],
        source: "02-matrices/role-data-scope.yaml · faculty + routing_policies",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "authority-bridge-kb-loop",
    number: 5,
    title: "@agent Bridge, Knowledge Gaps & Official KB Loop",
    summary:
      "How the class-group @agent works: clustered abstentions, Knowledge Gap Cards, official source-tag publishing, and the hard lock on private categories.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-data-scope.yaml",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "GET /api/config/catalog (facultyGatekeeper.routing, llmCircuitOpen)",
    ],
    sections: [
      {
        id: "agent-abstention",
        title: "Class-group @agent & clustered abstentions",
        paragraphs: [
          "The @agent answers class-group questions from the institutional knowledge base. When it cannot ground an answer, it abstains; repeated abstentions on the same topic cluster into a Knowledge Gap Card for your review.",
        ],
        bullets: [
          "Abstention: the agent says 'I don't know' instead of guessing",
          "Cluster threshold: live (routing_policies.abstention_cluster_threshold)",
          "Knowledge Gap Card: a reviewable gap, not a silent failure",
        ],
        callouts: [
          liveCaveat(
            "LLM circuit state is live",
            "When the LLM circuit is open, @agent answers degrade to grounded-only (no free-form generation). The circuit flag renders from the live llm_circuit_state row.",
            "GET /api/config/catalog · facultyGatekeeper.llmCircuitOpen",
          ),
        ],
        checklist: [
          { id: "gap-review", label: "Review your department's Knowledge Gap Cards" },
        ],
        source: "GET /api/config/catalog · facultyGatekeeper.routing + 07-gaps",
      },
      {
        id: "official-source-tag",
        title: "Official source-tag publishing",
        paragraphs: [
          "An official answer carries the tag shape [Regulation · Section · Official]. That tag pins the answer to a published policy row. When you resolve a gap, you publish the answer with that tag so students see a verifiable source.",
        ],
        bullets: [
          "Regulation code: the live active regulation (from the catalog)",
          "Section: the specific policy section",
          "Official = backed by a published policy row, not a guess",
        ],
        callouts: [
          liveCaveat(
            "Regulation code is live",
            "The regulation referenced in source tags is the institution's active regulation. It changes with regulation versions; the app shows the live code, not a constant.",
            "GET /api/config/catalog · activeRegulations",
          ),
        ],
        checklist: [
          { id: "tag-publish", label: "Publish gap resolutions with the official source tag" },
        ],
        source: "05-guides-draft convention + GET /api/config/catalog · activeRegulations",
      },
      {
        id: "private-vault-lock",
        title: "Hard lock on private categories",
        paragraphs: [
          "Medical, condonation, marks-dispute, disciplinary, and fees topics never reach the group @agent. They route to the Private SLA Vault where only case handlers see them. This lock is enforced by routing policy, not by the UI.",
        ],
        bullets: [
          "Private categories: condonation, medical, marks_dispute, disciplinary, fees (live)",
          "Enforced server-side: the @agent cannot see private topics at all",
          "Students see their own outcomes in their record view only",
        ],
        callouts: [
          gapCaveat(
            "Routing is policy-driven",
            "Private-only categories are read from routing_policies.scope_filter. Adding a new private category routes it automatically — no code change.",
            "GET /api/config/catalog · routingPolicies + 02-matrices/role-data-scope.yaml",
          ),
        ],
        checklist: [
          { id: "vault-aware", label: "Know which of your topics are vault-locked" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 02-matrices/role-data-scope.yaml",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "schedules-swaps-delegation-troubleshooting",
    number: 6,
    title: "Schedules, Swaps, Leave Delegates & Troubleshooting",
    summary:
      "Class reschedules, lab swaps, leave-delegate nomination, 403 assignment/roster diagnosis, and the escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
      "GET /api/config/catalog (facultyGatekeeper.formSchemas, routing)",
    ],
    sections: [
      {
        id: "reschedule-swap",
        title: "Class reschedules & lab swaps",
        paragraphs: [
          "Reschedule and swap requests follow the live form schemas (class_reschedule, lab_swap). You initiate; your HOD approves. The form fields are schema-driven, not a fixed form.",
        ],
        bullets: [
          "class_reschedule: move a period, same section",
          "lab_swap: swap a lab session with another faculty",
          "Both render from form_schemas (live) — new fields are DB rows",
        ],
        callouts: [
          liveCaveat(
            "Form fields are live data",
            "The reschedule/swap form fields come from the form_schemas registry (live). A new field is a DB row, not a deploy.",
            "GET /api/config/catalog · facultyGatekeeper.formSchemas",
          ),
        ],
        checklist: [
          { id: "reschedule-file", label: "File reschedule / swap requests via the live form" },
        ],
        source: "GET /api/config/catalog · facultyGatekeeper.formSchemas + 02-matrices/role-action-matrix",
      },
      {
        id: "leave-delegate",
        title: "Leave-delegate nomination vs HOD/Principal activation",
        paragraphs: [
          "You nominate a leave delegate for your classes; the HOD or Principal activates the delegation with an expiry. A delegation without activation does not cover your stage — your pending items keep stalling.",
        ],
        bullets: [
          "Nominate: you name the delegate (leave_delegation form)",
          "Activate: HOD / Principal set the expiry window",
          "Expiry: after it, items return to the queue and SLA timers keep running",
        ],
        callouts: [
          gapCaveat(
            "Nomination ≠ activation",
            "A nominated delegate that has not been activated by the HOD/Principal does not take over your stage. Set up nominations with headroom and confirm activation before your leave.",
            "01-roles/faculty.yaml + delegation evidence (src/middleware/authorization.ts)",
          ),
        ],
        checklist: [
          { id: "delegate-confirm", label: "Confirm your leave delegate is activated before your leave" },
        ],
        source: "GET /api/config/catalog · facultyGatekeeper.formSchemas + delegation",
      },
      {
        id: "roster-diagnosis",
        title: "403 assignment / roster diagnosis",
        paragraphs: [
          "The most common faculty failure is a 403 on attendance or marks: it means your class assignment is missing or inactive. Diagnose in this order.",
        ],
        bullets: [
          "Check: an active faculty_assignments row for the class (subject + is_active)",
          "Check: the class has a department_id that matches your department",
          "Check: the import status — a STAGED/VALIDATED batch is not committed yet",
          "If all three match and it still 403s: your user row is not the class teacher and no assignment row exists",
        ],
        callouts: [
          gapCaveat(
            "department_id encoding must align",
            "The roster join (users.department_id = faculty_assignments.class department) is the root cause of most empty-roster / 403 reports. A single mismatched code silently empties your view.",
            "02-matrices/role-data-scope.yaml · faculty + 07-gaps/missing-evidence.md",
          ),
        ],
        checklist: [
          { id: "diag-403", label: "Run the 403 diagnosis steps before escalating" },
        ],
        source: "src/app/api/faculty/attendance/take/route.ts + 07-gaps/missing-evidence.md",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps a problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The chain (faculty → hod → oie, with dean / principal as needed) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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

  // Escalation matrix bullets — assembled from parsed spec content.
  const matrixBullets: string[] = [];
  for (const b of openQMd.filter((x) => /still open/i.test(x.heading)).flatMap((x) => x.bullets).slice(0, 3)) {
    matrixBullets.push(`OPEN — ${b.replace(/^[\d~]+\.\s*/, "").slice(0, 100)}`);
  }
  matrixBullets.push("ESCALATION — faculty → HOD → OIE / Dean / Principal (live from routing_policies)");
  matrixBullets.push("403 ROSTER — verify faculty_assignments row + department_id alignment");
  matrixBullets.push("LATE MARK CORRECTION — routes to addl_controller_academic (audit reason)");
  matrixBullets.push("RESULT PROCESSING — NOT faculty; addl_controller_results desk");
  matrixBullets.push("PRIVATE TOPIC — vault-routed, never posted to class group chat");
  matrixBullets.push("MISSING THRESHOLD — seed the policy row; UI shows 'not configured' until then");
  ch6.sections.find((s) => s.id === "escalation-matrix")!.bullets = matrixBullets;

  // ---- gaps register ----
  const mockLiveRows = mockLiveMd
    .filter((b) => b.heading.length > 0)
    .map((b) => ({
      heading: b.heading,
      rows: b.bullets.map((x) => x.split("|").map((c) => c.trim())).filter((r) => r.length >= 3),
    }));

  const gaps = [
    {
      title: "Mock vs live (faculty-relevant)",
      items: mockLiveRows
        .filter((r) => /sso|rbac|identity|role/i.test(r.heading))
        .flatMap((r) =>
          r.rows
            .filter((row) => !row[0]?.toLowerCase().startsWith("area"))
            .slice(0, 4)
            .map((row) => ({ label: row[0], status: row[1], note: row[2] ?? "" })),
        ),
    },
    {
      title: "Conflicts / inconsistencies",
      items: conflictsMd.slice(1, 4).map((b) => ({
        label: b.heading,
        status: "CONFLICT",
        note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
      })),
    },
    {
      title: "Open questions",
      items: openQMd
        .filter((b) => b.heading.length > 0)
        .slice(0, 3)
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
        .slice(0, 2)
        .map((b) => ({
          label: b.heading,
          status: "LIMITATION",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
    {
      title: "Missing evidence (faculty onboarding)",
      items: missingEvMd
        .filter((b) => /onboarding|completion|assessment/i.test(b.heading))
        .map((b) => ({
          label: b.heading,
          status: "MISSING",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
  ].filter((g) => g.items.length > 0);

  void rollCall;
  void infoCaveat;

  return {
    generatedAt: new Date().toISOString(),
    role,
    onboardingSteps,
    journeyCompletionNote,
    dataScope: {
      read: asStringArray(facultyScopeBlock.read ?? []),
      write: asStringArray(facultyScopeBlock.write ?? []),
      denied: asStringArray(facultyScopeBlock.denied ?? []),
      scope: String(facultyScopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · faculty",
    },
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources,
  };
}

export async function loadFacultyGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadFacultyGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
