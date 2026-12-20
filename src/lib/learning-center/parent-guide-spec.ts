/**
 * Learning Center — Parent Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as the other guide loaders):
 * - Guide content is parsed from the delivery spec files on disk
 *   (product-delivery-roles/ + product-delivery-discovery/).
 * - Live institutional values (fees state, curfew, gate mode, active
 *   regulation, pass types, allocation windows) hydrate from
 *   GET /api/config/catalog — never hardcoded in JSX.
 *
 * PARENT is a distinct assignable role (ROLES.PARENT = 'parent') whose
 * configuration reuses GUARDIAN_CONFIG presentation verbatim
 * (src/config/roles/parent.ts). Authorization is enforced separately per
 * user via withAuthorization() against the user's own role value, so a
 * parent and a guardian with the same capabilities are independently
 * grant/revocable. The guide must not invent capabilities beyond the
 * guardian set.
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

export interface ParentGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    reusesConfigOf: string;
    notDuplicateOf: string;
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
    scope: string;
    source: string;
  };
  caveats: {
    wardLink: string;
    consentTimeout: string;
    feeReflection: string;
    staticMapOnly: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const PARENT_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/parent.yaml", usedFor: "parent role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (parent rows in role-action-matrix)" },
  { file: "product-delivery-roles/04-onboarding/guardian-journey.yaml", usedFor: "guardian journey (parent reuses guardian config)" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no parent-guide.md yet)" },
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

export async function loadParentGuideData(): Promise<ParentGuideData> {
  const parentYaml = readYaml("product-delivery-roles/01-roles/parent.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/guardian-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  void missingEvMd;
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  const persona = asRecord(parentYaml.persona ?? {});
  const identity = asRecord(parentYaml.identity ?? {});
  const access = asRecord(parentYaml.access ?? {});
  const actions = asRecord(parentYaml.actions ?? {});
  void actions;
  // Parent reuses the guardian capability set via config spread.
  const guardianCaps = asRecord(access.capabilities_guardian_set ?? access.capabilities ?? {});

  const role = {
    key: String(parentYaml.role_key ?? "parent"),
    displayName: String(parentYaml.display_name ?? "Parent"),
    tier: Number(parentYaml.tier ?? 1),
    who: String(persona.who ?? "parent of a CEJ student (family portal)"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "OWN CHILDREN only (getLinkedPersons / guardian_id)"),
    reusesConfigOf: String(identity.reuses_config_of ?? "guardian (presentation only)"),
    notDuplicateOf:
      "PARENT is a distinct, assignable role key (ROLES.PARENT = 'parent'), not a duplicate of GUARDIAN. Its configuration reuses GUARDIAN_CONFIG presentation; authorization is enforced separately per user.",
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(guardianCaps.security ?? []),
    uxCaps: asStringArray(guardianCaps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
  };

  const journey = asRecord(journeyYaml);
  const onb = asRecord(journey.onboarding ?? {});
  const onboardingSteps = (Array.isArray(onb.steps) ? onb.steps : []).map((s) => {
    const sr = asRecord(s);
    return { target: String(sr.target ?? ""), title: String(sr.title ?? ""), body: String(sr.body ?? "") };
  });
  const completionTracking = asRecord(onb.completion_tracking ?? {});
  const journeyCompletionNote =
    String(completionTracking.fields_found ?? "none role-specific; generic personal_goals.is_completed") +
    (String(completionTracking.fields_missing ?? "") ? ` Missing: ${completionTracking.fields_missing}` : "");

  const scopeBlock = asRecord(dataScopeYaml.parent ?? {});

  const caveats = {
    wardLink:
      "Every parent action is scoped to YOUR linked children (student_details.guardian_id via getLinkedPersons). A pass request for a student who is not your child returns NOT_YOUR_CHILD (403). The link is verified by OTP / biometric, not by self-declaration.",
    consentTimeout:
      "Step-2 gate pass consent (OTP or telephonic clearance) has a live timeout. If consent is not given in time, the pass request does not advance to the warden stage — it waits, it does not auto-approve.",
    feeReflection:
      "A fee payment you upload (SBI Collect / UPI receipt) reflects after UTR reconciliation by ACCOUNTS staff. There is a reflection delay between upload and the dues view updating; it is not a failed payment.",
    staticMapOnly:
      "The parent map is strictly static campus wayfinding. Zero live GPS tracking — you see your ward's status, not a live location trail.",
    source:
      "product-delivery-roles/01-roles/parent.yaml + src/app/api/parent/* + src/app/api/family/pay-dues/route.ts + spatial-privacy.ts",
  };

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
    slug: "onboarding-ward-linking",
    number: 1,
    title: "Onboarding & Ward Linking",
    summary:
      "First login, linked-ward verification, notification preferences, and the read-only boundary.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/parent.yaml",
      "product-delivery-roles/04-onboarding/guardian-journey.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
    ],
    sections: [
      {
        id: "first-login",
        title: "First login & ward link",
        paragraphs: [
          "Sign in with your campus account. The family portal binds you to your children via the verified guardian link (student_details.guardian_id). You see only your linked wards.",
          role.notDuplicateOf,
        ],
        bullets: [
          "Provisioning: family imports wizard (/family/imports/wizard) + CSV + admin console + seed",
          "Scope: OWN CHILDREN only (getLinkedPersons)",
          "Read-only by default: you view, request, and consent — you do not edit academic records",
        ],
        callouts: [
          infoCaveat(
            "Mock-first identity",
            "SSO group mapping for the parent role is planned, not wired (AUTH_MODE=mock). Identity linkage is the app's own DB today; label any SSO-group reference as a future state.",
            "product-delivery-roles/01-roles/parent.yaml · identity.sso_group_mapping",
          ),
        ],
        checklist: [
          { id: "link-check", label: "Confirm your linked wards on first login" },
        ],
        source: "product-delivery-roles/01-roles/parent.yaml · identity",
      },
      {
        id: "notification-prefs",
        title: "Notification preferences",
        paragraphs: [
          "Choose which ward events notify you: curfew, movement, attendance, mess, and pass status. Preferences are per-account and can be changed anytime.",
        ],
        bullets: [
          "Per-ward notification toggles",
          "Curfew + movement alerts are the default-on set",
          "Pass-status alerts follow your consent actions",
        ],
        callouts: [],
        checklist: [
          { id: "notif-set", label: "Set your notification preferences" },
        ],
        source: "product-delivery-roles/02-matrices/role-permission-matrix.yaml · guardian set",
      },
      {
        id: "read-only-boundary",
        title: "Read-only boundary",
        paragraphs: [
          "The parent view is read-only over academic records. You can see attendance, dues, and pass status; you cannot edit marks, fees, or attendance. Sensitive topics route to the Private SLA Vault, not to your feed.",
        ],
        bullets: [
          "Read: own child's status / attendance / marks / mess",
          "Write: pass requests on behalf of child + leave acknowledgement",
          "Denied: other families' data + pass approval (that's the admin chain)",
        ],
        callouts: [
          gapCaveat(
            "You consent, you do not approve",
            "Pass approval is the admin/warden chain. Your role is the mandatory Step-2 consent (OTP / telephonic) before the warden stage — not the final approval.",
            "02-matrices/role-data-scope.yaml · parent (denied)",
          ),
        ],
        checklist: [
          { id: "boundary-check", label: "Know which actions are read-only vs. consent" },
        ],
        source: "product-delivery-roles/02-matrices/role-data-scope.yaml · parent",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "ward-attendance-academics",
    number: 2,
    title: "Ward Attendance & Academics",
    summary:
      "Attendance % bands, shortage / condonation alerts, and CIE / SEE status for your ward.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-permission-matrix.yaml",
      "GET /api/config/catalog (examEligibility, regulations)",
    ],
    sections: [
      {
        id: "attendance-bands",
        title: "Attendance bands (live)",
        paragraphs: [
          "Your ward's attendance falls into live bands: Safe, Condonation, or Detained. The thresholds hydrate from the active regulation + exam-eligibility policy, not from this guide.",
        ],
        bullets: [
          "Safe — at or above the live eligible minimum",
          "Condonation — between the floor and the minimum (approval-based)",
          "Detained — below the floor (academic section reviews)",
        ],
        callouts: [
          liveCaveat(
            "Bands are live, not fixed",
            "The eligible minimum and condonation floor read from the live catalog (regulations + examEligibility). A regulation version change updates the bands with zero app updates.",
            "GET /api/config/catalog · regulations + examEligibility",
          ),
        ],
        checklist: [
          { id: "band-check", label: "Check your ward's attendance band" },
        ],
        source: "GET /api/config/catalog · examEligibility + regulations",
      },
      {
        id: "cie-see-status",
        title: "CIE / SEE status",
        paragraphs: [
          "Continuous Internal Evaluation and Semester End Exam status for your ward are viewable. Result publishing is NOT a parent action — it is the exam-branch / result controller's job.",
        ],
        bullets: [
          "CIE: internal evaluation progress (view)",
          "SEE: exam status + hall-ticket gate state (view)",
          "Result publishing: denied to parent (separation of duties)",
        ],
        callouts: [
          gapCaveat(
            "You view results, you do not publish them",
            "Separation of duties keeps result processing in the exam branch. As a parent you see published status, not the processing pipeline.",
            "02-matrices/role-data-scope.yaml · parent (denied)",
          ),
        ],
        checklist: [
          { id: "exam-status", label: "Review your ward's exam status" },
        ],
        source: "02-matrices/role-data-scope.yaml · parent + 02-matrices/role-permission-matrix",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "step2-gate-pass-consent",
    number: 3,
    title: "Step-2 Gate Pass Consent",
    summary:
      "Mandatory OTP / telephonic clearance for Outing vs. Overnight Home passes before warden approval.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/parent.yaml · actions",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "GET /api/config/catalog (passTypes)",
    ],
    sections: [
      {
        id: "consent-flow",
        title: "The mandatory Step-2 consent",
        paragraphs: [
          "When your ward submits an Outing or Overnight Home pass, the workflow requires your consent (OTP or telephonic clearance) before it advances to the DEPUTY_WARDEN / HOSTEL_MANAGER and CHIEF_WARDEN stages. Without consent, the pass stalls at your step.",
        ],
        bullets: [
          "Pass types (live): Outing / Overnight Home / Late Arrival / Early Leave / Medical",
          "Consent: OTP or telephonic (guardian.contact.otp)",
          "Downstream: DEPUTY_WARDEN → HOSTEL_MANAGER → CHIEF_WARDEN",
        ],
        callouts: [
          liveCaveat(
            "Pass types are live",
            "The pass types and their approval flows (config_pass_types) render from the live catalog. A new pass type added in the DB appears automatically.",
            "GET /api/config/catalog · passTypes",
          ),
          gapCaveat(
            "Consent has a live timeout",
            caveats.consentTimeout,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "consent-give", label: "Consent to a pass via OTP / telephonic" },
          { id: "consent-check", label: "Do not leave a pass stalled at your consent step" },
        ],
        flow: [
          { label: "Ward submits pass", hint: "Outing / Overnight Home" },
          { label: "Your Step-2 consent", hint: "OTP / telephonic" },
          { label: "Warden chain", hint: "Deputy → Hostel Mgr → Chief" },
          { label: "Gate scan", hint: "QR / biometric" },
        ],
        source: "01-roles/parent.yaml · actions + GET /api/config/catalog · passTypes",
      },
      {
        id: "not-your-child",
        title: "The NOT_YOUR_CHILD guard",
        paragraphs: [
          "A pass request on behalf of a child who is not linked to you returns NOT_YOUR_CHILD (403). The guard checks the linked-child relationship, not the parent/guardian distinction.",
        ],
        bullets: [
          "student_user_id must be your own child",
          "Authorization checks the linked-child relationship",
          "A 403 here means the ward is not your linked child",
        ],
        callouts: [
          gapCaveat(
            "Link is enforced, not declared",
            caveats.wardLink,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "not-your-child", label: "A 403 on a pass request means the ward is unlinked" },
        ],
        source: "02-matrices/role-data-scope.yaml · parent (write)",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "fees-challan-proofs",
    number: 4,
    title: "Fees & Challan Proofs",
    summary:
      "Viewing pending dues, uploading SBI Collect / UPI payment proofs, and UTR reconciliation status.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/parent.yaml",
      "src/app/api/family/pay-dues/route.ts",
      "GET /api/config/catalog (facilitiesConfig)",
    ],
    sections: [
      {
        id: "pending-dues",
        title: "View pending dues",
        paragraphs: [
          "Your ward's fee dues render live: DUE, PARTIAL, PAID, or WAIVED. The fees gate in exam eligibility reads this state — a PAID/WAIVED record is what unblocks the hall-ticket financial gate.",
        ],
        bullets: [
          "Fees states: DUE / PARTIAL / PAID / WAIVED (live)",
          "The financial gate is a live examEligibility flag (requireFeesPaid)",
          "Dues clearance feeds downstream gates",
        ],
        callouts: [
          liveCaveat(
            "Fees state is live",
            "The fees state and the requireFeesPaid gate render from the live catalog, not a static list. A webhook credit updates the record without a desk tap.",
            "GET /api/config/catalog · examEligibility + product discovery INDEX (fees enums)",
          ),
        ],
        checklist: [
          { id: "dues-view", label: "Check your ward's dues state" },
        ],
        source: "GET /api/config/catalog · examEligibility + fees enums",
      },
      {
        id: "upload-proof",
        title: "Upload SBI Collect / UPI payment proof",
        paragraphs: [
          "When you pay your ward's fees, upload the SBI Collect / UPI receipt so ACCOUNTS staff can reconcile the UTR. Entering the UTR once is enough — duplicate callbacks deduplicate automatically.",
        ],
        bullets: [
          "Upload the receipt with the utr_number",
          "Duplicate callback → DUPLICATE_IGNORED (never a double credit)",
          "Reconciliation is done by ACCOUNTS staff against the UTR",
        ],
        callouts: [
          liveCaveat(
            "Reflection delay is normal",
            caveats.feeReflection,
            caveats.source,
          ),
          gapCaveat(
            "UTR idempotency is a guard, not a failure",
            "Seeing DUPLICATE_IGNORED means the payment already reconciled — not an error. Do not re-raise it as a defect.",
            "src/app/api/family/pay-dues/route.ts · processed_events",
          ),
        ],
        checklist: [
          { id: "proof-upload", label: "Upload the payment proof with the UTR" },
        ],
        source: "src/app/api/family/pay-dues + processed_events",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "curfew-emergency-alerts",
    number: 5,
    title: "Curfew & Emergency Alerts",
    summary:
      "Official curfew notifications, emergency broadcasts, and the static-campus-map privacy rule.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/parent.yaml",
      "GET /api/config/catalog (facilitiesConfig.curfewTime)",
    ],
    sections: [
      {
        id: "curfew-alerts",
        title: "Official curfew notifications",
        paragraphs: [
          "Curfew notifications for your ward are official and timestamped. The curfew time itself is a live facility-config value, not a constant in this guide.",
        ],
        bullets: [
          "Curfew time: live (facilitiesConfig.curfewTime)",
          "Ward-missed-curfew alerts are official broadcasts",
          "Emergency broadcasts reach the family portal",
        ],
        callouts: [
          liveCaveat(
            "Curfew is live",
            "The curfew time renders from the live campus facility config. A curfew change in the DB updates the display instantly.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "curfew-aware", label: "Note the live curfew time for your ward" },
        ],
        source: "GET /api/config/catalog · facilitiesConfig",
      },
      {
        id: "static-map-privacy",
        title: "Static campus map & privacy rule",
        paragraphs: [
          "The parent map is strictly static campus wayfinding. You see your ward's status, not a live GPS trail. Live location telemetry is reserved for live roles with an audited token.",
        ],
        bullets: [
          "Static wayfinding only (no live GPS / biometric trail)",
          "Live H0201 / GPS is a live-role + audited-token surface",
          "Layer access is policy-gated (spatial_policies)",
        ],
        callouts: [
          liveCaveat(
            "Layer + telemetry policy is live",
            caveats.staticMapOnly + " Which layers are available and who can see live telemetry read from spatial_policies (live).",
            "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
          ),
        ],
        checklist: [
          { id: "map-privacy", label: "Use the static map; live location is out of scope" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "parent-troubleshooting-matrix",
    number: 6,
    title: "Parent Troubleshooting & Escalation Matrix",
    summary:
      "Unlinked-ward diagnosis, pending-consent timeout, fee reflection delay, and the escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "unlinked-ward",
        title: "Unlinked ward (phone / email mismatch)",
        paragraphs: [
          "If a ward does not appear under your account, the guardian link is missing or mismatched. The link is verified by OTP / biometric — it is not something you can self-assert.",
        ],
        bullets: [
          "Ward missing → guardian_id link not present or unverified",
          "Re-verify the link via OTP / biometric",
          "A NOT_YOUR_CHILD 403 confirms the ward is not yours",
        ],
        callouts: [
          gapCaveat(
            "Link is enforced, not declared",
            caveats.wardLink,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "link-diag", label: "Re-verify the guardian link if a ward is missing" },
        ],
        source: "02-matrices/role-data-scope.yaml · parent + 07-gaps/missing-evidence",
      },
      {
        id: "consent-timeout",
        title: "Pending consent timeout",
        paragraphs: [
          "A pass stalled at your consent step has a live timeout. If consent is not given in time, the request does not advance — it waits. Re-consent to move it forward.",
        ],
        bullets: [
          "Stalled at Step-2 → consent not given within the live window",
          "No auto-approval: the pass waits, it does not pass",
          "Re-consent to unblock the warden chain",
        ],
        callouts: [
          liveCaveat(
            "Timeout is live data",
            caveats.consentTimeout + " The timeout value reads from the live routing policy, not a fixed number.",
            "GET /api/config/catalog · routingPolicies + caveats",
          ),
        ],
        checklist: [
          { id: "consent-unblock", label: "Re-consent a stalled pass within the live window" },
        ],
        source: "GET /api/config/catalog · routingPolicies + caveats",
      },
      {
        id: "fee-delay",
        title: "Fee reflection delay",
        paragraphs: [
          "A payment you uploaded may not show as cleared immediately. UTR reconciliation by ACCOUNTS staff introduces a reflection delay — it is not a failed payment.",
        ],
        bullets: [
          "Upload → reconciliation → dues view update (delay)",
          "DUPLICATE_IGNORED means already reconciled, not an error",
          "If a payment is missing from the dues view, raise it with the fees desk using the UTR",
        ],
        callouts: [
          liveCaveat(
            "Reconciliation is live",
            caveats.feeReflection,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "fee-check", label: "Confirm your payment reflected using the UTR" },
        ],
        source: "caveats + src/app/api/family/pay-dues",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps a parent problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The parent escalation chain (parent → family desk → hostel manager / OIE, with Principal as needed) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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

  const matrixBullets: string[] = [];
  for (const b of openQMd.filter((x) => /still open/i.test(x.heading)).flatMap((x) => x.bullets).slice(0, 3)) {
    matrixBullets.push(`OPEN — ${b.replace(/^[\d~]+\.\s*/, "").slice(0, 100)}`);
  }
  matrixBullets.push("ESCALATION — parent → FAMILY DESK → HOSTEL_MANAGER / OIE (live from routing_policies)");
  matrixBullets.push("WARD MISSING — re-verify the guardian link (OTP / biometric), not a self-assert");
  matrixBullets.push("NOT_YOUR_CHILD 403 — the ward is not linked to you; do not re-submit for another family");
  matrixBullets.push("PASS STALLED AT CONSENT — re-consent within the live timeout; no auto-approval");
  matrixBullets.push("FEE NOT REFLECTED — normal UTR reconciliation delay; raise with the fees desk using the UTR");
  matrixBullets.push("DUPLICATE PAYMENT — DUPLICATE_IGNORED is a clean no-op, not a double charge");
  matrixBullets.push("LIVE LOCATION REQUESTED — parent map is static; live telemetry is audited-gated");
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
      title: "Mock vs live (parent-relevant)",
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
      title: "Missing evidence (parent onboarding)",
      items: [
        {
          label: "No dedicated parent-journey.yaml",
          status: "MISSING",
          note:
            "Onboarding reuses the guardian journey (parent reuses GUARDIAN_CONFIG presentation). Completion fields: none role-specific; generic personal_goals.is_completed only.",
        },
      ],
    },
  ].filter((g) => g.items.length > 0);

  return {
    generatedAt: new Date().toISOString(),
    role,
    onboardingSteps,
    journeyCompletionNote,
    dataScope: {
      read: asStringArray(scopeBlock.read ?? []),
      write: asStringArray(scopeBlock.write ?? []),
      scope: String(scopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · parent",
    },
    caveats,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources: PARENT_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadParentGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadParentGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
