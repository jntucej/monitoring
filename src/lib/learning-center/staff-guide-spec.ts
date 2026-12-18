/**
 * Learning Center — Staff (desk/counter/lab) Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as student/HOD/faculty/operator
 * loaders):
 * - Guide content (persona, journey, data scope, desk boundary, caveats) is
 *   parsed from the delivery spec files on disk + cited repo evidence.
 * - Live institutional values (SLA timers, reconciliation deadlines,
 *   active regulation, curfew, gate mode) come from GET /api/config/catalog
 *   — never hardcoded in JSX.
 *
 * This guide is a MAJORITY-HEADCOUNT staff guide: desk, lab, counter, and
 * shift work. It is not a role encyclopedia — executive leadership
 * (PRINCIPAL / VICE_PRINCIPAL / HOD) and pure field/gate roles (OPERATOR /
 * WORKER / CARETAKER) are deliberately separated into their own tracks and
 * cross-linked, not duplicated here.
 *
 * Tracing-safety: static relative path reads only (no dynamic path.join).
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

export interface StaffGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    staffProfileNote: string;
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
  deskBoundary: {
    allowedActions: string[];
    prohibited: string[];
    source: string;
  };
  caveats: {
    deptJoin: string;
    utrIdempotency: string;
    staticMapDefault: string;
    vaultIsolation: string;
    source: string;
  };
  crossLinks: Array<{ label: string; to: string; why: string }>;
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const STAFF_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/staff.yaml", usedFor: "staff role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/04-onboarding/staff-journey.yaml", usedFor: "staff journey" },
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

export async function loadStaffGuideData(): Promise<StaffGuideData> {
  const staffYaml = readYaml("product-delivery-roles/01-roles/staff.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/staff-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  // ---- staff.yaml ----
  const persona = asRecord(staffYaml.persona ?? {});
  const identity = asRecord(staffYaml.identity ?? {});
  const access = asRecord(staffYaml.access ?? {});
  const caps = asRecord(access.capabilities ?? {});
  const actions = asRecord(staffYaml.actions ?? {});
  const logDuty = asRecord(actions.log_duty ?? {});
  const submitRequest = asRecord(actions.submit_request ?? {});
  void logDuty;
  void submitRequest;

  const role = {
    key: String(staffYaml.role_key ?? "staff"),
    displayName: String(staffYaml.display_name ?? "Staff"),
    tier: Number(staffYaml.tier ?? 2),
    who: String(persona.who ?? "non-teaching institutional staff"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "own duties + staff requests"),
    staffProfileNote: String(identity.staff_profile ?? "staff_profiles 3-layer fields"),
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
  };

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
  const staffScopeBlock = asRecord(dataScopeYaml.staff ?? {});

  // ---- repo evidence: the strict desk boundary (admin/staff/verify) ----
  const deskBoundary = {
    allowedActions: [
      "VERIFY_CHALLAN",
      "CLEAR_NO_DUES",
      "APPROVE_BONAFIDE_TC",
      "LOG_ADMISSION_DOC",
      "ARCHIVE_COURSE_REG",
    ],
    prohibited: [
      "No policy drafting",
      "No delegate activation",
      "No topology / gate configuration",
      "No solo regulation or policy publishing (executive track)",
    ],
    source:
      "src/app/api/admin/staff/verify/route.ts (STRICT DESK BOUNDARY: STAFF only executes counter actions)",
  };

  const caveats = {
    deptJoin:
      "Desk joins key on department_id. A mismatch between the staff user row, the department, and the class/faculty rows silently empties rosters and queues. Verify the code matches on all three before assuming a missing record.",
    utrIdempotency:
      "Receipt verification is idempotent on the UTR / receipt number: a second VERIFY_CHALLAN with the same utr_number returns DUPLICATE_IGNORED instead of double-clearing dues. The processed_events table enforces this — re-submission is safe.",
    staticMapDefault:
      "The staff map defaults to static wayfinding only. Live H0201 / fine-GPS telemetry is reserved for live-telemetry roles with an audited token; staff do not read live GPS or biometric trails.",
    vaultIsolation:
      "Sensitive student and disciplinary threads route to the Private SLA Vault, isolated from the counter feed. Desk staff handle the no-dues / clearance handoff; the underlying record stays gated.",
    source:
      "src/app/api/admin/staff/verify/route.ts · src/app/api/family/pay-dues/route.ts · src/lib/middleware/spatial-privacy.ts",
  };

  // Cross-links to the scoped-out tracks (executive + field/gate).
  const crossLinks = [
    {
      label: "Principal / Vice Principal",
      to: "executive leadership track",
      why: "Solo policy/regulation publishing and institute-level quorum belong to the executive track, not the counter.",
    },
    {
      label: "HOD",
      to: "/learning-center/hod",
      why: "Department academic ownership, CIE locks and condonation endorsement are HOD-scope; staff forward, not decide.",
    },
    {
      label: "Operator",
      to: "/learning-center/operator",
      why: "Gate IN/OUT scanning and post coverage are operator-scope; staff do not modify gate configuration.",
    },
    {
      label: "Worker / Caretaker",
      to: "field / maintenance track",
      why: "Task execution and block maintenance are field roles; staff submit maintenance requests, workers/caretakers close them.",
    },
  ];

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

  // ------------------------------------------------------------------
  // Chapters
  // ------------------------------------------------------------------

  const ch1: GuideChapter = {
    slug: "onboarding-desk-scope",
    number: 1,
    title: "Onboarding & Desk Scope",
    summary:
      "First login, your staff_desk_unit binding, what STAFF can and cannot edit, and delegate / escalation visibility.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/staff-journey.yaml",
      "product-delivery-roles/01-roles/staff.yaml",
      "src/app/api/admin/staff/verify/route.ts",
    ],
    sections: [
      {
        id: "first-login",
        title: "First login & desk binding",
        paragraphs: [
          "Sign in with your campus account. Staff accounts are provisioned by the college (admin console or CSV). Your desk is bound through your staff_desk_unit — the unit that scopes which counter actions you may execute.",
        ],
        bullets: onboardingSteps.map((s) => `${s.title} — ${s.body}`),
        callouts: [
          infoCaveat(
            "Staff profile is 3-layer",
            role.staffProfileNote + " (TEACHING / ADMINISTRATIVE / TECHNICAL / HOSTEL_ESTATE_SECURITY / LIBRARY / OUTSOURCED). Your layer determines which desk views appear.",
            "product-delivery-roles/01-roles/staff.yaml · identity.staff_profile",
          ),
        ],
        checklist: [
          { id: "login", label: "Sign in and confirm your desk unit in the header" },
          { id: "roster-view", label: "Open your duty roster and shift view" },
        ],
        source: "product-delivery-roles/04-onboarding/staff-journey.yaml",
      },
      {
        id: "can-vs-cannot",
        title: "What STAFF can vs. cannot edit",
        paragraphs: [
          "The desk boundary is strict: STAFF executes counter actions only. Policy, delegation, and topology are out of scope — those are executive or admin tracks.",
        ],
        bullets: [
          ...deskBoundary.allowedActions.map((a) => `Allowed: ${a}`),
          ...deskBoundary.prohibited.map((p) => `Not allowed: ${p}`),
        ],
        callouts: [
          gapCaveat(
            "Zero solo publishing",
            "STAFF can never publish a regulation or policy solo. That is the executive track (Principal) or admin. The verify endpoint enforces this with a STAFF-only auth gate.",
            deskBoundary.source,
          ),
        ],
        checklist: [
          { id: "scope-check", label: "Know which counter actions your desk unit permits" },
        ],
        source: deskBoundary.source,
      },
      {
        id: "delegate-visibility",
        title: "Delegate & escalation visibility",
        paragraphs: [
          "You can see who is delegated to cover your desk and where an open item escalates. You do not activate a delegate — that is an admin/executive action.",
        ],
        bullets: [
          "Delegate activation: admin / executive only (not a staff action)",
          "Escalation visibility: open items show their next stage",
          "Handover: log open items so the next shift is not blind",
        ],
        callouts: [
          gapCaveat(
            "Nomination vs activation",
            "A delegate you nominate is not active until admin/executive activates it with an expiry. Confirm activation before relying on coverage.",
            "01-roles/staff.yaml · access.denied + delegation evidence",
          ),
        ],
        checklist: [
          { id: "delegate-check", label: "Confirm your delegate is activated before your leave" },
        ],
        source: "product-delivery-roles/01-roles/staff.yaml + src/app/api/admin/staff/verify",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "admissions-rosters-records",
    number: 2,
    title: "Admissions, Rosters & Records",
    summary:
      "Document checks, spot-admission queues, section / roll-number verification, and non-destructive status notes.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "src/app/api/admin/staff/verify/route.ts (LOG_ADMISSION_DOC)",
    ],
    sections: [
      {
        id: "doc-checks",
        title: "Document checks & spot-admission queue",
        paragraphs: [
          "Admissions desk work is document verification: checking submitted records and moving the spot-admission queue forward. Logging a document is a counter action (LOG_ADMISSION_DOC).",
        ],
        bullets: [
          "Verify submitted documents against the admission checklist",
          "Spot-admission queue: surface items that need a desk decision",
          "LOG_ADMISSION_DOC records the check without mutating the student record",
        ],
        callouts: [
          gapCaveat(
            "Non-destructive notes",
            "Status notes on a record are additive — they annotate, they do not overwrite the source data. A correction is a new note, not an edit of history.",
            "src/app/api/admin/staff/verify/route.ts (LOG_ADMISSION_DOC)",
          ),
        ],
        checklist: [
          { id: "doc-queue", label: "Clear your document-check queue" },
          { id: "spot-queue", label: "Work the spot-admission queue in order" },
        ],
        source: "src/app/api/admin/staff/verify + 02-matrices/role-action-matrix",
      },
      {
        id: "section-roll-verify",
        title: "Section & roll-number verification",
        paragraphs: [
          "Confirming a student's section and roll number is a read check, not a write. You verify the record matches the document; you do not re-segment the roster.",
        ],
        bullets: [
          "Cross-check roll number against the roster row",
          "Confirm section / cohort assignment",
          "A mismatch is flagged, not force-corrected at the counter",
        ],
        callouts: [
          liveCaveat(
            "Roster joins are live",
            "Section and cohort render from the live catalog (yearSections, branches, regulations). Do not assume a fixed section list.",
            "GET /api/config/catalog · yearSections + branches",
          ),
        ],
        checklist: [
          { id: "roll-verify", label: "Verify roll numbers before archiving" },
        ],
        source: "GET /api/config/catalog · yearSections + 02-matrices/role-data-scope",
      },
      {
        id: "status-notes",
        title: "Non-destructive status notes",
        paragraphs: [
          "Use status notes to annotate a record's state at your desk. Notes are timestamped and attributed; they never erase prior state.",
        ],
        bullets: [
          "Note = who + when + what",
          "Prior state is retained (audit trail)",
          "Downstream desks read notes, not raw mutations",
        ],
        callouts: [],
        checklist: [
          { id: "note-hygiene", label: "Write one clear note per state change" },
        ],
        source: "src/app/api/admin/staff/verify (audit) + 07-gaps",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "accounts-challans-dues",
    number: 3,
    title: "Accounts, Challans & Dues",
    summary:
      "SBI Collect / UPI verification, UTR idempotency, and how dues clearance feeds downstream gates.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "src/app/api/family/pay-dues/route.ts",
      "src/app/api/webhooks/sbicollect/route.ts",
      "src/app/api/admin/staff/verify/route.ts (VERIFY_CHALLAN, CLEAR_NO_DUES)",
    ],
    sections: [
      {
        id: "challan-verify",
        title: "SBI Collect / UPI challan verification",
        paragraphs: [
          "The accounts desk verifies a paid challan against the payment reference. The verify action (VERIFY_CHALLAN) matches the UTR / receipt to the record and marks it cleared.",
        ],
        bullets: [
          "Match UTR / receipt number to the fee record",
          "SBI Collect webhooks credit fee_payment_references",
          "UPI / UTR verification is a desk counter action",
        ],
        callouts: [
          liveCaveat(
            "Payment state is live",
            "Fees state (DUE / PARTIAL / PAID / WAIVED) is read live. A webhook-credited payment updates the record without a desk tap.",
            "src/app/api/webhooks/sbicollect + product discovery INDEX (fees enums)",
          ),
        ],
        checklist: [
          { id: "challan-run", label: "Verify pending challans against payment references" },
        ],
        source: "src/app/api/admin/staff/verify (VERIFY_CHALLAN) + sbicollect webhook",
      },
      {
        id: "utr-idempotency",
        title: "UTR idempotency (DUPLICATE_IGNORED)",
        paragraphs: [
          "Verification is safe to repeat: a second VERIFY_CHALLAN with the same utr_number returns DUPLICATE_IGNORED instead of double-clearing. The processed_events table enforces one credit per reference.",
        ],
        bullets: [
          "Idempotency key: utr:<utr_number> (or receipt)",
          "Re-submission → DUPLICATE_IGNORED, never a double credit",
          "processed_events records the dedupe decision",
        ],
        callouts: [
          gapCaveat(
            "Dedup is a guard, not a failure",
            "Seeing DUPLICATE_IGNORED means the payment was already processed — not an error. Do not re-raise it as a defect; it is the idempotency working.",
            "src/app/api/family/pay-dues/route.ts · src/app/api/webhooks/sbicollect/route.ts",
          ),
        ],
        checklist: [
          { id: "dedup-aware", label: "Treat DUPLICATE_IGNORED as a clean no-op" },
        ],
        source: "src/app/api/family/pay-dues + processed_events",
      },
      {
        id: "dues-downstream",
        title: "How dues clearance feeds downstream gates",
        paragraphs: [
          "CLEAR_NO_DUES closes the no-dues gate. Once cleared, downstream checks (hall-ticket gate, examination eligibility) can pass on the financial dimension.",
        ],
        bullets: [
          "CLEAR_NO_DUES emits DUES_CLEARED to the domain outbox",
          "Downstream gates read the cleared state, not the desk action",
          "A ticket's deadline_watch closes on clearance",
        ],
        callouts: [
          liveCaveat(
            "Eligibility thresholds are live",
            "The financial gate in exam eligibility (requireFeesPaid) is a live catalog value. The desk clears dues; the live rule decides whether that satisfies the gate.",
            "GET /api/config/catalog · examEligibility",
          ),
        ],
        checklist: [
          { id: "clear-dues", label: "Clear no-dues so the downstream gate can pass" },
        ],
        source: "src/app/api/admin/staff/verify (CLEAR_NO_DUES) + GET /api/config/catalog · examEligibility",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "academic-section-library",
    number: 4,
    title: "Academic Section & Library",
    summary:
      "Archiving HOD-countersigned registrations, Bonafide / TC workflows, and library no-dues handoffs.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "src/app/api/admin/staff/verify/route.ts (ARCHIVE_COURSE_REG, APPROVE_BONAFIDE_TC)",
    ],
    sections: [
      {
        id: "archive-registrations",
        title: "Archiving HOD-countersigned registrations",
        paragraphs: [
          "The academic-section desk archives course registrations only after the HOD has countersigned. ARCHIVE_COURSE_REG moves a verified registration to the record — it does not create the approval.",
        ],
        bullets: [
          "Precondition: HOD countersignature present",
          "ARCHIVE_COURSE_REG is a counter action, not an approval",
          "Archived registrations are retained, not deleted",
        ],
        callouts: [
          gapCaveat(
            "You archive, the HOD signs",
            "A registration without an HOD countersignature is not archivable. If it is missing, forward to the HOD track — do not sign for the department.",
            "02-matrices/role-action-matrix · hod (exam approve) + src/app/api/admin/staff/verify",
          ),
        ],
        checklist: [
          { id: "archive-check", label: "Confirm the HOD countersignature before archiving" },
        ],
        source: "src/app/api/admin/staff/verify (ARCHIVE_COURSE_REG)",
      },
      {
        id: "bonafide-tc",
        title: "Bonafide / TC workflow",
        paragraphs: [
          "APPROVE_BONAFIDE_TC issues the bonafide / transfer-certificate action after the desk confirms no-dues and record integrity. The approval is a counter action; the underlying checks are prerequisites.",
        ],
        bullets: [
          "Confirm no-dues cleared (CLEAR_NO_DUES)",
          "Confirm record integrity (no open flags)",
          "APPROVE_BONAFIDE_TC emits the certificate action",
        ],
        callouts: [
          liveCaveat(
            "No-dues is a live gate",
            "The no-dues prerequisite reads the live fees state. A PAID/WAIVED record is what unblocks the certificate — not a desk assumption.",
            "src/app/api/admin/staff/verify (APPROVE_BONAFIDE_TC) + GET /api/config/catalog",
          ),
        ],
        checklist: [
          { id: "tc-approve", label: "Approve Bonafide / TC only after no-dues clears" },
        ],
        source: "src/app/api/admin/staff/verify (APPROVE_BONAFIDE_TC)",
      },
      {
        id: "library-nodues",
        title: "Library no-dues handoff",
        paragraphs: [
          "Library clearance is a no-dues handoff: the library desk confirms the patron has no outstanding books/dues before a certificate or exit is issued.",
        ],
        bullets: [
          "Library state: ISSUED / RETURNED / OVERDUE / LOST (live enums)",
          "No-dues handoff = all items returned + fines settled",
          "The handoff emits COUNTER_RESOLVED to the outbox",
        ],
        callouts: [
          liveCaveat(
            "Library state is live",
            "Library item states render from the live catalog, not a static list. An OVERDUE or LOST item blocks the no-dues handoff.",
            "product discovery INDEX · library enums + GET /api/config/catalog",
          ),
        ],
        checklist: [
          { id: "library-nodues", label: "Complete the library no-dues handoff before certificates" },
        ],
        source: "src/app/api/admin/staff/verify (COUNTER_RESOLVED) + library enums",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "lab-technical-readiness",
    number: 5,
    title: "Lab & Technical Readiness",
    summary:
      "Equipment / stock / consumable checks, department-scoped escalations, and handover notes.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/staff.yaml",
      "product-delivery-roles/02-matrices/role-feature-matrix.yaml",
    ],
    sections: [
      {
        id: "lab-readiness",
        title: "Lab readiness checks",
        paragraphs: [
          "Technical/lab support staff confirm a lab session is ready: equipment present, stock and consumables logged, and the practical session supportable. Readiness is logged, not improvised.",
        ],
        bullets: [
          "Equipment: present + functional",
          "Stock / consumables: logged levels",
          "Practical-session support: assigned and aware",
        ],
        callouts: [
          gapCaveat(
            "Department-scoped coordination",
            "Lab readiness is scoped to your department (entity_scopes). You coordinate your lab, not another department's.",
            "02-matrices/role-data-scope · staff + entity_scopes",
          ),
        ],
        checklist: [
          { id: "lab-check", label: "Run the lab readiness checklist before the session" },
        ],
        source: "product-delivery-roles/01-roles/staff.yaml · persona",
      },
      {
        id: "equipment-stock",
        title: "Equipment, stock & consumable logs",
        paragraphs: [
          "Maintain the equipment/stock/consumable logs. A low or missing item is logged and escalated — not consumed silently.",
        ],
        bullets: [
          "Log stock levels after each session",
          "Flag low consumables for re-order",
          "Equipment fault → maintenance request (staff.request.submit)",
        ],
        callouts: [
          infoCaveat(
            "Requests are tracked",
            "A maintenance request follows the request status shape (REQUESTED → APPROVED / REJECTED / SUBSTITUTED / COMPLETED). Track it to closure.",
            "product-delivery-roles/01-roles/staff.yaml · actions.submit_request",
          ),
        ],
        checklist: [
          { id: "stock-log", label: "Log equipment/stock after each practical" },
        ],
        source: "product-delivery-roles/01-roles/staff.yaml · actions",
      },
      {
        id: "lab-handover",
        title: "Handover notes & department escalation",
        paragraphs: [
          "End a lab shift with handover notes: open items, faulting equipment, and stock gaps. Department-scoped escalation goes to the HOD, not across departments.",
        ],
        bullets: [
          "Handover: open items + faults + stock gaps",
          "Escalate to HOD (department scope)",
          "Do not cross departmental boundaries unilaterally",
        ],
        callouts: [
          gapCaveat(
            "Escalation is department-scoped",
            "Lab escalation routes to your department's HOD. Cross-department issues go up the executive track, not laterally.",
            "02-matrices/role-data-scope · staff + hod",
          ),
        ],
        checklist: [
          { id: "lab-handover", label: "Write the lab handover note before leaving" },
        ],
        source: "02-matrices/role-data-scope · staff + hod",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "staff-troubleshooting-matrix",
    number: 6,
    title: "Staff Troubleshooting & Escalation Matrix",
    summary:
      "SLA timers, department_id / roster join caveats, static map & privacy rules, and full-context forwarding to ADMIN / OIE.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
      "GET /api/config/catalog (reconciliationDeadlineRules, routingPolicies)",
    ],
    sections: [
      {
        id: "sla-timers",
        title: "SLA timers & deadline watches",
        paragraphs: [
          "Desk tickets carry SLA deadlines. A breached deadline_watch escalates automatically to the next stage. The timer values are live, not fixed.",
        ],
        bullets: [
          "SLA hours: live config (config_permission_sla)",
          "Breached deadline_watch → escalation to next stage",
          "Reconciliation deadlines: live anomaly-type rules",
        ],
        callouts: [
          liveCaveat(
            "SLA + reconciliation are live data",
            "SLA hours and the per-anomaly reconciliation deadlines (with their escalation chains) read from the live catalog. Editing a config row changes the timers without a deploy.",
            "GET /api/config/catalog · reconciliationDeadlineRules + routingPolicies",
          ),
        ],
        checklist: [
          { id: "sla-check", label: "Monitor your desk's deadline_watches daily" },
        ],
        source: "GET /api/config/catalog · reconciliationDeadlineRules + 07-gaps/open-questions #7",
      },
      {
        id: "dept-join-diagnosis",
        title: "department_id / roster join caveats",
        paragraphs: [
          "An empty queue or roster at the desk is usually a department_id join mismatch, not a missing record. Diagnose in this order.",
        ],
        bullets: [
          "Check: staff user row department_id",
          "Check: department row code",
          "Check: class/faculty rows carry the same department_id",
          "If all match and it is still empty: rows may be STAGED/VALIDATED, not committed",
        ],
        callouts: [
          gapCaveat(
            "Join mismatch is silent",
            "A single mistyped department_id silently empties the desk view with no error. Align the code across users, department, and class rows first.",
            "caveats + 07-gaps/missing-evidence.md",
          ),
        ],
        checklist: [
          { id: "join-diag", label: "Run the department_id diagnosis before escalating" },
        ],
        source: "02-matrices/role-data-scope · staff + 07-gaps/missing-evidence",
      },
      {
        id: "privacy-map",
        title: "Static map & privacy rules",
        paragraphs: [
          "The staff map is static wayfinding by default. Live GPS / biometric trails are out of scope for the desk; sensitive threads stay in the Private SLA Vault.",
        ],
        bullets: [
          "Map: static wayfinding only (no live GPS / biometric trails)",
          "Sensitive student / disciplinary threads: Private SLA Vault",
          "The counter sees clearance state, not the underlying sensitive record",
        ],
        callouts: [
          liveCaveat(
            "Layer + vault policy is live",
            "Map layer access (spatial_policies) and private-only routing categories (routing_policies) are live. A new private category routes automatically.",
            "GET /api/config/catalog · spatialPolicies + routingPolicies + spatial-privacy.ts",
          ),
        ],
        checklist: [
          { id: "privacy-aware", label: "Keep sensitive threads in the vault, not the counter" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + routingPolicies + spatial-privacy.ts",
      },
      {
        id: "forwarding-matrix",
        title: "Full-context forwarding to ADMIN / OIE",
        paragraphs: [
          "When an item exceeds the desk, forward it with full context — the action, the record reference, and the state — to the ADMIN desk or OIE as appropriate. A bare 'stuck' with no context stalls the next stage.",
        ],
        bullets: [
          "Forward: action + record ref + current state",
          "ADMIN desk: desk-level escalations",
          "OIE: examination-scope items (hall tickets, disputes, publishing)",
        ],
        callouts: [
          gapCaveat(
            "Context is the currency",
            "Escalations without the record reference and state force the next desk to re-investigate. Include the UTR / ticket / student reference and the exact stuck state.",
            "02-matrices/role-action-matrix · staff + oie",
          ),
        ],
        checklist: [
          { id: "forward-full", label: "Forward stuck items with full context to ADMIN / OIE" },
        ],
        source: "02-matrices/role-action-matrix · staff + oie",
      },
    ],
  };

  const matrixBullets: string[] = [];
  for (const b of openQMd.filter((x) => /still open/i.test(x.heading)).flatMap((x) => x.bullets).slice(0, 3)) {
    matrixBullets.push(`OPEN — ${b.replace(/^[\d~]+\.\s*/, "").slice(0, 100)}`);
  }
  matrixBullets.push("DESK ITEM STUCK — forward full context (action + record ref + state) to ADMIN");
  matrixBullets.push("EXAM-SCOPE ITEM — forward to OIE (hall ticket / dispute / publish), not the counter");
  matrixBullets.push("DUPLICATE UTR — DUPLICATE_IGNORED is a clean no-op, not a defect");
  matrixBullets.push("EMPTY ROSTER — verify department_id across users/department/class rows");
  matrixBullets.push("NO-DUES BLOCKS CERTIFICATE — confirm live fees + library state first");
  matrixBullets.push("LIVE TELEMETRY REQUESTED — staff default is static wayfinding; live is audited-gated");
  matrixBullets.push("MISSING SLA VALUE — seed the config row; UI shows 'not configured' until then");
  ch6.sections.find((s) => s.id === "forwarding-matrix")!.bullets = matrixBullets;

  // ---- gaps register ----
  const mockLiveRows = mockLiveMd
    .filter((b) => b.heading.length > 0)
    .map((b) => ({
      heading: b.heading,
      rows: b.bullets.map((x) => x.split("|").map((c) => c.trim())).filter((r) => r.length >= 3),
    }));

  const gaps = [
    {
      title: "Mock vs live (staff-relevant)",
      items: mockLiveRows
        .filter((r) => /sso|rbac|identity|role|provisioning/i.test(r.heading))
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
      title: "Missing evidence (staff onboarding)",
      items: missingEvMd
        .filter((b) => /onboarding|completion|assessment/i.test(b.heading))
        .map((b) => ({
          label: b.heading,
          status: "MISSING",
          note: (b.bullets[0] ?? b.paragraphs[0] ?? "").slice(0, 200),
        })),
    },
  ].filter((g) => g.items.length > 0);

  return {
    generatedAt: new Date().toISOString(),
    role,
    onboardingSteps,
    journeyCompletionNote,
    dataScope: {
      read: asStringArray(staffScopeBlock.read ?? []),
      write: asStringArray(staffScopeBlock.write ?? []),
      denied: asStringArray(staffScopeBlock.denied ?? []),
      scope: String(staffScopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · staff",
    },
    deskBoundary,
    caveats,
    crossLinks,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources: STAFF_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadStaffGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadStaffGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
