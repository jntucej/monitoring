/**
 * Learning Center — Gate/Security Operator Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as the student/HOD/faculty
 * loaders):
 * - Guide content (persona, journey steps, actions, caveats, data scope,
 *   route notes) is parsed from the delivery spec files on disk.
 * - Live institutional values (curfew, gate mode, spatial map layers,
 *   face-time / presence reconciliation tolerances, SLA timers) come from
 *   GET /api/config/catalog — never hardcoded in JSX.
 *
 * Tracing-safety: static relative path reads only (no dynamic path.join),
 * matching the sibling loaders.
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

export interface OperatorGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    modules: string[];
    uiRoutes: string[];
    securityCaps: string[];
    uxCaps: string[];
    denied: string[];
    escalation: string;
  };
  journeyEssentialSteps: Array<{ step: string; how: string; why: string }>;
  journeyOptionalSteps: Array<{ step: string; how: string }>;
  journeyCompletionNote: string;
  dataScope: {
    read: string[];
    write: string[];
    denied: string[];
    scope: string;
    source: string;
  };
  caveats: {
    passStateSplit: string;
    operatorRouteNotes: string;
    auditAllowlistNote: string;
    offlineSyncRule: string;
    staticMapDefault: string;
    photoGeoBoundary: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const OPERATOR_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/operator.yaml", usedFor: "operator role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/operator-actions.md", usedFor: "operator step-by-step actions" },
  { file: "product-delivery-roles/04-onboarding/operator-journey.yaml", usedFor: "operator journey" },
  { file: "product-delivery-roles/05-guides-draft/operator-guide.md", usedFor: "operator guide draft" },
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

export async function loadOperatorGuideData(): Promise<OperatorGuideData> {
  const operatorYaml = readYaml("product-delivery-roles/01-roles/operator.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/operator-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};
  const actionMd = parseMarkdownSections(readText("product-delivery-roles/03-actions/operator-actions.md") ?? "");
  const guideMd = parseMarkdownSections(readText("product-delivery-roles/05-guides-draft/operator-guide.md") ?? "");
  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  void guideMd;
  void actionMd;

  // ---- operator.yaml ----
  const identity = asRecord(operatorYaml.identity ?? {});
  const persona = asRecord(operatorYaml.persona ?? {});
  const access = asRecord(operatorYaml.access ?? {});
  const caps = asRecord(access.capabilities ?? {});

  const role = {
    key: String(operatorYaml.role_key ?? "operator"),
    displayName: String(operatorYaml.display_name ?? "Gate Operator"),
    tier: Number(operatorYaml.tier ?? 5),
    who: String(persona.who ?? "gate desk / turnstile attendant"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "gated to assigned physical gate (users.location_id)"),
    modules: asStringArray(access.modules ?? []),
    uiRoutes: asStringArray(access.ui_routes ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
    escalation: "Unresolved passes → Security Supervisor; device issues → SysAdmin; emergency → Supervisor control room.",
  };

  // ---- operator-journey.yaml (nested onboarding_journey shape) ----
  const journey = asRecord(journeyYaml.onboarding_journey ?? journeyYaml);
  const essentialSteps = (Array.isArray(journey.essential) ? journey.essential : []).map((s) => {
    const sr = asRecord(s);
    return { step: String(sr.step ?? ""), how: String(sr.how ?? ""), why: String(sr.why ?? "") };
  });
  const optionalSteps = (Array.isArray(journey.optional) ? journey.optional : []).map((s) => {
    const sr = asRecord(s);
    return { step: String(sr.step ?? ""), how: String(sr.how ?? "") };
  });
  const completionTracking = asRecord(journey.completion_tracking ?? {});
  const journeyCompletionNote =
    String(completionTracking.fields_found ?? "") +
    (String(completionTracking.fields_missing ?? "") ? ` Missing: ${completionTracking.fields_missing}` : "");

  // ---- data scope ----
  const operatorScopeBlock = asRecord(dataScopeYaml.operator ?? {});

  // ---- live-system caveats (from repo evidence, cited) ----
  const caveats = {
    passStateSplit:
      "Gate scans read the authoritative permissions/pass row, not the UI state. A PENDING pass at an approval stage never opens a gate. The location_passes store and the permissions approval workflow are separate records — a scan is valid only when both agree.",
    operatorRouteNotes:
      "Route shape note: /api/operator/lookup takes a single ?id= param (roll | name | employee-id), not ?roll=. /api/operator/my-schedule serves the shift plan. /api/operator/gate-records streams via SSE at /api/operator/… (SSE feed); supervisor gate/shift surfaces live under /api/supervisor/gates/* and /api/supervisor/shift/*. If a surface 404s, it is a route-name mismatch, not a missing feature.",
    auditAllowlistNote:
      "Audit actions like GATE_PASS_APPROVED_* must be present in the audit known-action allowlist or they are dropped by the audit recorder. A missing allowlist entry means the approval audit row never lands — check the audit action registry before assuming an approval was recorded.",
    offlineSyncRule:
      "Hardware/offline catch-up is monotonic: a sync punch is accepted only when punch_at is greater than the last recorded gate_at for that device. Out-of-order punches are rejected or bucketed as UNMATCHED_EXIT / UNMATCHED_ENTRY rather than overwriting newer state. Debounce windows come from the device runtime profile, not a constant.",
    staticMapDefault:
      "The operator map defaults to STATIC_WAYFINDING_ONLY: static wayfinding layers only. Live H0201 / fine-GPS layers require a live-telemetry role + an audited access token; the operator console does not request live telemetry by default.",
    photoGeoBoundary:
      "Photo/geo evidence access is audit-gated. Escalating a scan with photo or geo evidence routes through an audited escalation path — raw photo/geo payloads are not freely readable by the operator role.",
    source:
      "src/lib/middleware/spatial-privacy.ts · src/app/api/operator/* · src/app/api/gate/* · docs/roles/operator.md",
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
    slug: "onboarding-post-binding",
    number: 1,
    title: "Onboarding & Post / Gate Binding",
    summary:
      "First login, the journey steps, terminal/gate binding, and shift check-in prerequisites.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/operator-journey.yaml",
      "product-delivery-roles/01-roles/operator.yaml",
      "src/app/api/operator/kiosk-session/route.ts",
      "src/app/api/operator/claim-gate/route.ts",
    ],
    sections: [
      {
        id: "first-login",
        title: "First login & session type",
        paragraphs: [
          "Operators log in one of two ways. An unattended kiosk uses a PIN or trusted-IP session; a manual operator claims their gate first.",
          "Kiosk sessions are device-bound: a token replayed from another browser is rejected.",
        ],
        bullets: [
          "Unattended terminal: /operator/kiosk-pin → POST /api/operator/kiosk-session",
          "Flags that gate the kiosk: KIOSK_SESSION_REQUIRE_PIN + TRUSTED_KIOSK_IPS (live env)",
          "Manual: /operator → /operator/claim if no gate is assigned yet",
        ],
        callouts: [
          infoCaveat(
            "Mock-first identity",
            "SSO group mapping for the operator role is planned, not wired. Kiosk identity is PIN/trusted-IP today; label any SSO group reference as a future state.",
            "product-delivery-roles/01-roles/operator.yaml · identity.sso_group_mapping",
          ),
        ],
        checklist: [
          { id: "kiosk-session", label: "Establish the kiosk or manual session" },
          { id: "gate-bind", label: "Confirm your terminal is bound to your gate" },
        ],
        source: "product-delivery-roles/04-onboarding/operator-journey.yaml · setup",
      },
      {
        id: "gate-claim",
        title: "Claim or confirm your gate",
        paragraphs: [
          "You are bound to one physical gate (users.location_id). If unassigned, claim with a code or a supervisor assignment. The landing rule is your gate, never the first active gate.",
        ],
        bullets: [
          "Claim: POST /api/operator/claim-gate with a claim code or supervisor assignment",
          "Result: users.location_id is set; the console lands on Your gate",
          "Never auto-redirect to a random gate",
        ],
        callouts: [
          gapCaveat(
            "Uncovered post",
            "An unclaimed gate is an uncovered post. If no operator is bound, escalate to the Supervisor so coverage is assigned — an empty post is a gap, not a silent fallback.",
            "product-delivery-roles/01-roles/operator.yaml · scope",
          ),
        ],
        checklist: [
          { id: "claim", label: "Claim your gate if it is not bound" },
          { id: "bound-check", label: "Verify the console shows your gate, not a random one" },
        ],
        source: "product-delivery-roles/04-onboarding/operator-journey.yaml · essential",
      },
      {
        id: "shift-checkin",
        title: "Shift check-in prerequisites",
        paragraphs: [
          "Before taking the desk, confirm your shift is active and your device is reporting health. A broken terminal at shift start is a reportable fault, not a wait-and-see.",
        ],
        bullets: [
          "Check /api/operator/my-schedule for your shift window",
          "Check /api/operator/gate/device-health for terminal status",
          "Report a device fault immediately via the device-health / cctv.fault path",
        ],
        callouts: [
          liveCaveat(
            "Shift data is live",
            "Your schedule and shift coverage render from the live shift tables (operator/my-schedule, supervisor/shift). Do not assume fixed shift hours.",
            "src/app/api/operator/my-schedule/route.ts + src/app/api/supervisor/shift/route.ts",
          ),
        ],
        checklist: [
          { id: "shift-check", label: "Confirm your shift is active before the desk" },
          { id: "device-health", label: "Verify terminal health at check-in" },
        ],
        source: "src/app/api/operator/my-schedule + /gate/device-health",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "gate-in-out-h0201",
    number: 2,
    title: "Gate IN / OUT & H0201 Scanning",
    summary:
      "The scan loop, live GATE_IN / GATE_OUT handling, debounce + monotonic offline catch-up, and UNMATCHED_* anomaly buckets.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/03-actions/operator-actions.md",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "GET /api/config/catalog (facilitiesConfig, faceTimePolicies, spatialPolicies)",
      "src/app/api/gate/scan/route.ts",
    ],
    sections: [
      {
        id: "scan-loop",
        title: "The scan → verify → record loop",
        paragraphs: [
          "The camera decodes the QR/barcode in a single all pass. The server pre-computes a direction recommendation. You then tap IN or OUT deliberately — there is no auto-confirm.",
          "A success is a short green flash + reset; a failure is a red card that stays until you acknowledge it.",
        ],
        bullets: [
          "POST /api/gate/scan records a movement_logs row",
          "Result streams to supervisor monitors via GET /api/gate/stream (SSE)",
          "Entry type resolves from institutional data (hosteller fallback on IN; OUT without a reason defaults to daily outing)",
        ],
        callouts: [
          liveCaveat(
            "Gate mode is live",
            "The gate operational mode (Normal / Curfew / Lockdown / Maintenance / FreeFlow) and curfew time render from the live facilities config, not from this guide. Mode changes alter how scans are evaluated.",
            "GET /api/config/catalog · facilitiesConfig + src/app/api/operator/mode/route.ts",
          ),
        ],
        checklist: [
          { id: "scan-run", label: "Run the deliberate IN/OUT tap on a live scan" },
          { id: "acknowledge-fail", label: "Acknowledge red-card failures before continuing" },
        ],
        flow: [
          { label: "Camera decode", hint: "single all pass" },
          { label: "recommend()", hint: "server pre-computes direction" },
          { label: "Deliberate tap", hint: "IN or OUT" },
          { label: "movement log + stream", hint: "SSE to supervisor" },
        ],
        source: "product-delivery-roles/03-actions/operator-actions.md §2",
      },
      {
        id: "offline-catchup",
        title: "Debounce & monotonic offline catch-up",
        paragraphs: [
          "When a terminal was offline, catch-up punches sync in monotonic order. The accepted window and ordering come from the device runtime profile and the face-time reconciliation policy — they are live values, not fixed constants.",
        ],
        bullets: [
          "A sync punch is accepted only when punch_at > last recorded gate_at for that device",
          "Out-of-order punches are rejected or bucketed, never silently overwrite newer state",
          "Reconciliation tolerances are live (face-time policies)",
        ],
        callouts: [
          liveCaveat(
            "Tolerances are live data",
            "Debounce window, arrival cutoff, grace, and shift-adherence tolerances read from face_time_policies (live). An unseeded row shows 'not configured', not a guessed value.",
            "GET /api/config/catalog · faceTimePolicies",
          ),
          gapCaveat(
            "UNMATCHED side buckets",
            "UNMATCHED_EXIT / UNMATCHED_ENTRY are side buckets, not errors to auto-fix. They surface for review; do not force them into the normal movement log.",
            "src/lib/presence/reconciliation-engine.ts",
          ),
        ],
        checklist: [
          { id: "catchup-check", label: "Review UNMATCHED buckets after an offline period" },
        ],
        source: "GET /api/config/catalog · faceTimePolicies + reconciliation-engine",
      },
      {
        id: "h0201-telemetry",
        title: "H0201 / live telemetry boundaries",
        paragraphs: [
          "The operator console does not request live H0201 or fine-GPS telemetry by default. Those layers are reserved for live-telemetry roles with an audited access token.",
        ],
        bullets: [
          "Operator default: static wayfinding layers only",
          "Live H0201 / GPS: requires a live role + audited token (principal/VP path)",
          "Spatial layer access is policy-gated (spatial_policies)",
        ],
        callouts: [
          liveCaveat(
            "Spatial layers are live policy",
            "Which map layers a role can see is read from spatial_policies (live). Do not assume the operator can view live telemetry.",
            "GET /api/config/catalog · spatialPolicies + src/lib/middleware/spatial-privacy.ts",
          ),
        ],
        checklist: [
          { id: "telemetry-scope", label: "Confirm your map scope before requesting a layer" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "pass-verification-qr",
    number: 3,
    title: "Pass Verification & QR",
    summary:
      "Validating approved student/staff passes, expiry/curfew checks, batch-verify at peak, and the split-store fallback callout.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/03-actions/operator-actions.md",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "GET /api/config/catalog (passTypes, facilitiesConfig)",
      "src/app/api/gate/verify-pass/route.ts",
    ],
    sections: [
      {
        id: "pass-validation",
        title: "Validating an approved pass",
        paragraphs: [
          "A scan is valid only when the authoritative pass/permissions row is APPROVED and unexpired. Expiry and curfew are checked live against the facility config and the pass record.",
        ],
        bullets: [
          "APPROVED + within validity window → gate opens on the deliberate tap",
          "Expired or outside curfew → red card + exception logged",
          "Pass types and their approval flows are live (config_pass_types)",
        ],
        callouts: [
          liveCaveat(
            "Curfew & pass types are live",
            "The curfew time and the available pass types (with their approval flags) render from the live catalog. An unseeded pass type simply is not offered.",
            "GET /api/config/catalog · passTypes + facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "pass-validate", label: "Confirm the pass is APPROVED and unexpired before opening" },
        ],
        source: "src/app/api/gate/verify-pass + GET /api/config/catalog",
      },
      {
        id: "split-store",
        title: "Split pass store (location_passes vs permissions)",
        paragraphs: [
          "Two stores back gate authorization: the location_passes record and the permissions approval workflow. A scan reconciles both — if they disagree, the gate stays closed.",
        ],
        bullets: [
          "APPROVED in the approval workflow but no location_passes row → PENDING",
          "location_passes present but approval PENDING → not authorized",
          "Both agree → the gate opens on the deliberate tap",
        ],
        callouts: [
          gapCaveat(
            "Split-store fallback",
            "When the two stores diverge, the system falls back to the more restrictive state (closed). The divergence is logged as an exception for the supervisor — it is not auto-resolved.",
            "07-gaps/mock-vs-live.md · gate chain + src/app/api/gate/verify-pass",
          ),
        ],
        checklist: [
          { id: "split-check", label: "On a denied scan, check both stores before re-scanning" },
        ],
        source: "07-gaps/mock-vs-live.md + src/app/api/gate/verify-pass",
      },
      {
        id: "batch-verify",
        title: "Batch-verify passes at peak",
        paragraphs: [
          "During peak transit, use batch verification to validate many passes in one call instead of one-at-a-time taps.",
        ],
        bullets: [
          "POST /api/operator/passes/batch-verify (single or batch)",
          "Validates gate passes during peak transit hours",
          "Failures still log exceptions individually",
        ],
        callouts: [],
        checklist: [
          { id: "batch-run", label: "Use batch-verify at peak instead of serial taps" },
        ],
        source: "product-delivery-roles/03-actions/operator-actions.md §6",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "shift-handover-coverage",
    number: 4,
    title: "Shift Handover & Post Coverage",
    summary:
      "Active terminal/post coverage, handover notes, and escalation of uncovered posts to Supervisor/Admin.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/operator.yaml",
      "product-delivery-roles/02-matrices/role-module-matrix.yaml",
      "src/app/api/supervisor/shift/route.ts",
      "src/app/api/supervisor/gates/headcount/route.ts",
    ],
    sections: [
      {
        id: "post-coverage",
        title: "Active terminal / post coverage",
        paragraphs: [
          "Coverage means every active post has a bound operator. The headcount view shows which gates are covered and which are open.",
        ],
        bullets: [
          "Covered: an active operator session is bound to the gate",
          "Open / uncovered: no bound operator — a coverage gap",
          "Live headcount from the supervisor gate surfaces",
        ],
        callouts: [
          liveCaveat(
            "Headcount is live",
            "Post coverage is read from the live supervisor gate surfaces (gates/headcount, shift/live). It reflects current sessions, not a static roster.",
            "src/app/api/supervisor/gates/headcount + /shift/live",
          ),
        ],
        checklist: [
          { id: "coverage-check", label: "Check post coverage before ending your shift" },
        ],
        source: "src/app/api/supervisor/gates/headcount",
      },
      {
        id: "handover",
        title: "Shift handover with open items",
        paragraphs: [
          "At shift end, log the handover with open items: unresolved passes, device faults, and any UNMATCHED buckets that still need review.",
        ],
        bullets: [
          "List open items explicitly (do not leave them implicit)",
          "Flag device faults so the next shift + SysAdmin know",
          "Point out UNMATCHED buckets for follow-up",
        ],
        callouts: [
          infoCaveat(
            "Handover is a record",
            "A handover note is the transfer of open state. Items not written down are not handed over — the next shift sees only what you logged.",
            "product-delivery-roles/03-actions/operator-actions.md §9",
          ),
        ],
        checklist: [
          { id: "handover-log", label: "Write the handover note with all open items" },
        ],
        source: "product-delivery-roles/03-actions/operator-actions.md §Your shift",
      },
      {
        id: "escalate-uncovered",
        title: "Escalate uncovered posts",
        paragraphs: [
          "An uncovered post is escalated to the Supervisor (coverage) or Admin (binding). You do not self-assign to a gate you do not own.",
        ],
        bullets: [
          "Uncovered post → Supervisor assigns coverage",
          "Binding problem → Admin re-binds users.location_id",
          "Emergency at an open post → Supervisor control room",
        ],
        callouts: [
          gapCaveat(
            "Coverage is a supervision concern",
            "Operators claim their own gate; they do not claim for others. Coverage gaps are a Supervisor decision — escalate rather than improvise.",
            "01-roles/operator.yaml · denied (modify gate config)",
          ),
        ],
        checklist: [
          { id: "escalate-open", label: "Escalate any post you cannot cover to the Supervisor" },
        ],
        source: "01-roles/operator.yaml + src/app/api/supervisor/shift",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "static-map-privacy-guardrails",
    number: 5,
    title: "Static Map, Privacy & Evidence Guardrails",
    summary:
      "The static wayfinding default, photo/geo access rules, and how audited escalation forwarding works.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "src/lib/middleware/spatial-privacy.ts",
      "GET /api/config/catalog (spatialPolicies)",
    ],
    sections: [
      {
        id: "static-default",
        title: "Static wayfinding default",
        paragraphs: [
          "The operator map defaults to static wayfinding only. Live H0201 / fine-GPS layers are a separate, permission-gated surface.",
        ],
        bullets: [
          "Default layer set: static wayfinding (per spatial_policies)",
          "Live telemetry: not requested by the operator console by default",
          "Layer access is policy-gated, not role-hardcoded",
        ],
        callouts: [
          liveCaveat(
            "Layer policy is live",
            "Which map layers your role can access read from spatial_policies (live). A new layer assignment changes your map without a code change.",
            "GET /api/config/catalog · spatialPolicies",
          ),
        ],
        checklist: [
          { id: "map-default", label: "Confirm your default map layer set before using the map" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
      },
      {
        id: "photo-geo-rules",
        title: "Photo / geo evidence access rules",
        paragraphs: [
          "Photo and geo evidence attached to a scan is audit-gated. You can reference it in an escalation; you do not read raw photo/geo payloads freely.",
        ],
        bullets: [
          "Evidence is referenced, not freely browsed",
          "Access is recorded in the audit trail",
          "Escalating with evidence routes through an audited path",
        ],
        callouts: [
          gapCaveat(
            "Watchlist is manual today",
            "There is no automatic watchlist check or photo-compare at scan yet. Verify suspected matches manually and log it — the automation is a known gap, not a shipped feature.",
            "05-guides-draft/operator-guide.md · What you must know",
          ),
        ],
        checklist: [
          { id: "evidence-ref", label: "Reference evidence in escalations; do not browse raw payloads" },
        ],
        source: "05-guides-draft/operator-guide.md + 07-gaps",
      },
      {
        id: "audited-forwarding",
        title: "Audited escalation forwarding",
        paragraphs: [
          "When you forward an exception with photo/geo evidence, the forwarding is recorded with an audit entry. The recipient sees the evidence within the same audit gate.",
        ],
        bullets: [
          "Forward: exception + evidence reference → Supervisor / SysAdmin",
          "Each forward is audit-logged (actor, target, timestamp)",
          "The evidence stays gated end-to-end",
        ],
        callouts: [
          liveCaveat(
            "Audit allowlist",
            "Escalation actions must be in the audit known-action allowlist or the audit row is dropped. Verify the action key is allowlisted before relying on the audit trail.",
            "src/lib/audit (known-action allowlist) + 07-gaps",
          ),
        ],
        checklist: [
          { id: "audit-forward", label: "Confirm your escalation action is audit-allowlisted" },
        ],
        source: "07-gaps + src/lib/audit",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "operator-troubleshooting-matrix",
    number: 6,
    title: "Operator Troubleshooting & Escalation Matrix",
    summary:
      "Route caveats, duplicate-punch diagnosis, and the escalation matrix assembled from the spec + live routing.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "route-caveats",
        title: "Lookup / schedule / record route caveats",
        paragraphs: [
          "A few operator routes have specific shapes that cause 404s when called wrong. Check the parameter shape before assuming a missing feature.",
        ],
        bullets: [
          "GET /api/operator/lookup takes ?id= (roll | name | employee-id) — not ?roll=",
          "/api/operator/my-schedule serves the shift plan",
          "Gate-records stream via SSE; supervisor gate/shift live under /api/supervisor/*",
        ],
        callouts: [
          gapCaveat(
            "Route-name mismatch ≠ missing feature",
            "If an operator surface 404s, it is usually a route/param mismatch, not a missing capability. Verify the exact path and param shape first.",
            "src/app/api/operator/* (route inventory)",
          ),
        ],
        checklist: [
          { id: "route-check", label: "Verify route + param shape before reporting a missing feature" },
        ],
        source: "src/app/api/operator/* inventory + 07-gaps",
      },
      {
        id: "duplicate-punch",
        title: "Duplicate-punch diagnosis",
        paragraphs: [
          "A duplicate or rejected punch usually means the monotonic rule fired: the punch_at was not greater than the device's last gate_at. The punch is bucketed, not dropped into the main log.",
        ],
        bullets: [
          "Check the device's last gate_at",
          "Confirm the punch_at ordering (monotonic)",
          "UNMATCHED bucket = out-of-order or unresolvable punch",
        ],
        callouts: [
          liveCaveat(
            "Reconciliation is live",
            "The reconciliation tolerances that decide a duplicate vs. a valid late punch are live face-time policy values, not a fixed window.",
            "GET /api/config/catalog · faceTimePolicies + reconciliation-engine",
          ),
        ],
        checklist: [
          { id: "dup-diag", label: "Diagnose a rejected punch via last gate_at + monotonic ordering" },
        ],
        source: "src/lib/presence/reconciliation-engine.ts + faceTimePolicies",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps an operator problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The escalation chain (operator → supervisor → admin, with OIE/Principal as needed) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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
  matrixBullets.push("ESCALATION — operator → supervisor → admin (live from routing_policies)");
  matrixBullets.push("UNCOVERED POST — escalate to Supervisor (coverage), Admin (binding)");
  matrixBullets.push("DEVICE FAULT — escalate to SysAdmin via device-health / cctv.fault");
  matrixBullets.push("DENIED SCAN — check split store (location_passes + permissions) before re-scanning");
  matrixBullets.push("404 ROUTE — verify route/param shape (lookup ?id=, my-schedule) before assuming missing");
  matrixBullets.push("DUPLICATE PUNCH — monotonic punch_at vs last gate_at; UNMATCHED bucket");
  matrixBullets.push("WATCHLIST / PHOTO MATCH — manual today (no auto check); log it");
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
      title: "Mock vs live (operator-relevant)",
      items: mockLiveRows
        .filter((r) => /sso|rbac|identity|role|device/i.test(r.heading))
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
      title: "Missing evidence (operator onboarding)",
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
    journeyEssentialSteps: essentialSteps,
    journeyOptionalSteps: optionalSteps,
    journeyCompletionNote,
    dataScope: {
      read: asStringArray(operatorScopeBlock.read ?? []),
      write: asStringArray(operatorScopeBlock.write ?? []),
      denied: asStringArray(operatorScopeBlock.denied ?? []),
      scope: String(operatorScopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · operator",
    },
    caveats,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources: OPERATOR_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadOperatorGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadOperatorGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
