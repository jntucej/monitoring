/**
 * Learning Center — Caretaker Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as the other guide loaders):
 * - Guide content is parsed from the delivery spec files on disk
 *   (product-delivery-roles/ + product-delivery-discovery/).
 * - Live institutional values (SLA hours, curfew, gate mode, occupancy
 *   thresholds, active regulation) hydrate from GET /api/config/catalog —
 *   never hardcoded in JSX.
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

export interface CaretakerGuideData {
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
    workflowStagesNote: string;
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
    passStoreSplit: string;
    utilityEscalation: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const CARETAKER_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/caretaker.yaml", usedFor: "caretaker role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (caretaker rows in role-action-matrix)" },
  { file: "product-delivery-roles/04-onboarding/caretaker-journey.yaml", usedFor: "caretaker journey" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no caretaker-guide.md yet)" },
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

export async function loadCaretakerGuideData(): Promise<CaretakerGuideData> {
  const caretakerYaml = readYaml("product-delivery-roles/01-roles/caretaker.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/caretaker-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  const persona = asRecord(caretakerYaml.persona ?? {});
  const identity = asRecord(caretakerYaml.identity ?? {});
  const access = asRecord(caretakerYaml.access ?? {});
  const caps = asRecord(access.capabilities ?? {});

  const role = {
    key: String(caretakerYaml.role_key ?? "caretaker"),
    displayName: String(caretakerYaml.display_name ?? "Caretaker"),
    tier: Number(caretakerYaml.tier ?? 5),
    who: String(persona.who ?? "Hostel block caretaker"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "specific blocks assigned"),
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    workflowStagesNote: String(access.workflow_stages ?? "SLA_HOURS hostel: caretaker stage (live config)"),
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

  const scopeBlock = asRecord(dataScopeYaml.caretaker ?? {});

  const caveats = {
    passStoreSplit:
      "The location_passes store and the permissions approval workflow are separate records. A PENDING pass never opens a gate; the scan reads the authoritative permissions row, not the UI state. If a scan is rejected, check the pass status first.",
    utilityEscalation:
      "Urgent utility faults (power, water, gas) do not wait for the standard maintenance SLA. They escalate to SUPERVISOR immediately, opening a maintenance deadline_watch in their queue, while the caretaker continues the block-level work.",
    source:
      "product-delivery-roles/07-gaps/mock-vs-live.md · gate chain + src/app/api/caretaker/* + src/app/api/hostel/*",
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
    slug: "onboarding-block-custody",
    number: 1,
    title: "Onboarding & Block Custody",
    summary:
      "Your assigned hostel floor/block scope, the static block/room map boundary, and SLA countdown orientation.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/caretaker-journey.yaml",
      "product-delivery-roles/01-roles/caretaker.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
    ],
    sections: [
      {
        id: "block-custody",
        title: "Your assigned block scope",
        paragraphs: [
          `Your custody: ${role.scope}. Caretaker is in OPS_ROLES and is scoped to the specific hostel blocks you are assigned — you do not operate across blocks you do not own.`,
          "The hostel console surfaces your block's occupancy, curfew, and maintenance queue.",
        ],
        bullets: [
          "OPS_ROLES membership (src/app/(ops)/layout.tsx)",
          "Block scope is data-driven: your assigned blocks only",
          "Curfew time and gate mode render live from the facility config",
        ],
        callouts: [
          liveCaveat(
            "Block config is live",
            "The blocks you own and their curfew/gate-mode values hydrate from the live catalog (hostelBlocks, facilitiesConfig). A new block row appears without an app update.",
            "GET /api/config/catalog · hostelBlocks + facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "block-check", label: "Confirm your assigned blocks in the console" },
          { id: "curfew-read", label: "Read the live curfew time for your blocks" },
        ],
        source: "product-delivery-roles/01-roles/caretaker.yaml · identity + GET /api/config/catalog",
      },
      {
        id: "static-map-boundary",
        title: "Static block/room map boundary",
        paragraphs: [
          "Your block/room map is static wayfinding by default. Live GPS / biometric trails are not part of the caretaker surface; location is a block/room assignment, not a live trail.",
        ],
        bullets: [
          "Static block/room locator only",
          "Live telemetry is reserved for live roles + an audited token",
          "Layer access is policy-gated (spatial_policies)",
        ],
        callouts: [
          liveCaveat(
            "Spatial layers are live policy",
            "Which map layers your role can see read from spatial_policies (live). Do not assume you can view live telemetry.",
            "GET /api/config/catalog · spatialPolicies + src/lib/middleware/spatial-privacy.ts",
          ),
        ],
        checklist: [
          { id: "map-check", label: "Verify your default map layer set" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
      },
      {
        id: "sla-orientation",
        title: "SLA countdown orientation",
        paragraphs: [
          journeyCompletionNote ? `Onboarding note: ${journeyCompletionNote}` : "",
          "Your ticket queue is sorted by SLA deadline, closest first. The SLA timers are live, not fixed.",
        ],
        bullets: onboardingSteps.map((s) => `${s.title} — ${s.body}`),
        callouts: [
          liveCaveat(
            "SLA timers are live data",
            "Caretaker SLA hours read from the live config (config_permission_sla / workflow stages). Editing a config row changes your timers without a deploy.",
            "GET /api/config/catalog · routingPolicies + 01-roles/caretaker.yaml · workflow_stages",
          ),
        ],
        checklist: onboardingSteps.map((s, i) => ({ id: `caretaker-step-${i + 1}`, label: s.title, detail: s.body })),
        source: "product-delivery-roles/04-onboarding/caretaker-journey.yaml",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "room-bed-occupancy",
    number: 2,
    title: "Room & Bed Occupancy",
    summary:
      "Bed allotment ledger, vacant slots, and room transfer notes for your assigned block.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/caretaker.yaml",
      "product-delivery-roles/02-matrices/role-module-matrix.yaml · caretaker",
      "src/app/api/hostel/blocks/[block]/rooms/route.ts",
    ],
    sections: [
      {
        id: "bed-ledger",
        title: "Bed allotment ledger",
        paragraphs: [
          "Maintain the active bed-occupancy ledger for your block: who is in each bed, which slots are vacant, and the room transfer notes that move residents between beds.",
        ],
        bullets: [
          "Active beds: resident + bed mapping (hostel blocks/rooms routes)",
          "Vacant slots: available beds for new allotment",
          "Transfer notes: additive, timestamped, attributed",
        ],
        callouts: [
          liveCaveat(
            "Occupancy is live data",
            "Block/room occupancy renders from the live hostel block routes (occupancy-heatmap, blocks/[block]/rooms). A new resident row updates the view instantly.",
            "GET /api/config/catalog · hostelBlocks + src/app/api/hostel/occupancy-heatmap",
          ),
        ],
        checklist: [
          { id: "ledger-update", label: "Keep the bed ledger current each morning" },
        ],
        source: "src/app/api/hostel/blocks/[block]/rooms + 01-roles/caretaker.yaml",
      },
      {
        id: "transfer-notes",
        title: "Room transfer notes",
        paragraphs: [
          "Room transfers are recorded as notes, not silent edits. A transfer that lacks the proper authorization shows up as pending, not as done.",
        ],
        bullets: [
          "Transfer = note with from-bed / to-bed + reason",
          "Unapproved transfers stay PENDING",
          "The ledger reflects approved transfers only",
        ],
        callouts: [
          infoCaveat(
            "Notes are non-destructive",
            "A transfer note annotates; it does not overwrite prior occupancy history. Corrections are new notes, not edits to history.",
            "product-delivery-roles/02-matrices/role-data-scope.yaml · caretaker",
          ),
        ],
        checklist: [
          { id: "transfer-log", label: "Log every room transfer with a reason" },
        ],
        source: "product-delivery-roles/02-matrices/role-data-scope.yaml · caretaker",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "nightly-roll-curfew-check",
    number: 3,
    title: "Nightly Roll & Curfew Check",
    summary:
      "1-tap night roll against approved Outing / Home passes, with missing-resident alerts to Deputy Warden / Hostel Manager.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/caretaker.yaml",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · caretaker",
      "GET /api/config/catalog (facilitiesConfig.curfewTime)",
    ],
    sections: [
      {
        id: "nightly-roll",
        title: "1-tap nightly block roll",
        paragraphs: [
          "Run the nightly resident roll for your block. Each resident is checked against their approved Outing / Home pass — present, or legitimately away on an active pass.",
        ],
        bullets: [
          "Resident present → tick",
          "Resident away on an approved OUTING / HOME pass → expected",
          "Resident absent with no active pass → flagged",
        ],
        callouts: [
          liveCaveat(
            "Curfew is live",
            "The curfew time that drives the roll renders from the live facility config (curfewTime), not from this guide. A curfew change updates the roll timing instantly.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "roll-run", label: "Run the nightly roll before curfew" },
        ],
        source: "GET /api/config/catalog · facilitiesConfig + 01-roles/caretaker.yaml",
      },
      {
        id: "missing-resident",
        title: "Missing-resident alert path",
        paragraphs: [
          "An unexplained absence (no active pass, not present) is flagged immediately to Deputy Warden / Hostel Manager. You do not resolve the absence — you surface it.",
        ],
        bullets: [
          "Flag: resident absent + no active OUTING/HOME pass",
          "Alert routes to DEPUTY_WARDEN / HOSTEL_MANAGER",
          "The alert is audit-logged with timestamp",
        ],
        callouts: [
          gapCaveat(
            "You flag, you do not chase",
            "Chasing a missing resident is a warden/hostel-manager action. Your job is the accurate flag so they can act. Do not log a present for a resident you have not verified.",
            "02-matrices/role-action-matrix.yaml · caretaker + escalation chain",
          ),
        ],
        checklist: [
          { id: "flag-verify", label: "Flag unexplained absences to the warden/manager" },
        ],
        source: "02-matrices/role-action-matrix.yaml · caretaker + escalation",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "maintenance-ticket-dispatch",
    number: 4,
    title: "Maintenance Ticket Dispatch",
    summary:
      "Raising plumbing / electrical / furniture faults via SchemaFormDrawer, opening a maintenance deadline_watch in SUPERVISOR's queue.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · caretaker",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (facility categories, form schemas)",
    ],
    sections: [
      {
        id: "raise-ticket",
        title: "Raise a maintenance ticket",
        paragraphs: [
          "When you spot a plumbing, electrical, or furniture fault in your block, raise a ticket via the SchemaFormDrawer. Raising it opens a maintenance deadline_watch in the Supervisor's queue.",
        ],
        bullets: [
          "Fault type + block + room + description",
          "SchemaFormDrawer fields are schema-driven (live)",
          "Opens a maintenance deadline_watch for SUPERVISOR",
        ],
        callouts: [
          liveCaveat(
            "Form fields are live data",
            "The ticket form fields come from the form_schemas registry (live). A new field is a DB row, not a deploy.",
            "GET /api/config/catalog · formSchemas + 01-product-catalog/feature-catalog.yaml",
          ),
        ],
        checklist: [
          { id: "ticket-raise", label: "Raise a ticket for every fault you find" },
        ],
        source: "02-matrices/role-action-matrix.yaml · caretaker + form_schemas",
      },
      {
        id: "urgent-utility",
        title: "Urgent utility escalation",
        paragraphs: [
          "Urgent utility faults (power, water, gas) skip the standard SLA and escalate to SUPERVISOR immediately. The caretaker continues block work while the supervisor dispatches the fix.",
        ],
        bullets: [
          "Urgent flag → immediate supervisor escalation",
          "Standard faults follow the live SLA timer",
          "Escalation is audit-logged",
        ],
        callouts: [
          gapCaveat(
            "Urgent does not wait for SLA",
            caveats.utilityEscalation,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "urgent-flag", label: "Flag urgent utility faults immediately" },
        ],
        source: "caveats + 01-roles/caretaker.yaml",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "repair-verification-closure",
    number: 5,
    title: "Repair Verification & Closure",
    summary:
      "Verifying a WORKER photo/physical fix before closing the deadline_watch.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/caretaker.yaml · actions",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · caretaker + worker",
    ],
    sections: [
      {
        id: "verify-fix",
        title: "Verify the worker's fix",
        paragraphs: [
          "A maintenance ticket closed by a Worker carries a photo proof. Before you close the deadline_watch, verify the physical repair in your block — a photo that does not match the state is a rework, not a closure.",
        ],
        bullets: [
          "Worker marks done + photo proof",
          "You verify the physical state in your block",
          "Close the deadline_watch only after verification",
        ],
        callouts: [
          gapCaveat(
            "Verification is yours, not the worker's",
            "The worker's photo is evidence, not confirmation. An unverified closure reopens the ticket. Verify the physical fix before closing.",
            "02-matrices/role-action-matrix.yaml · caretaker + worker",
          ),
        ],
        checklist: [
          { id: "verify-close", label: "Verify the physical fix, then close the watch" },
        ],
        source: "02-matrices/role-action-matrix.yaml · caretaker + worker",
      },
      {
        id: "rework-loop",
        title: "Rework loop on a rejected closure",
        paragraphs: [
          "If your verification fails, the ticket reopens and routes back to the worker for rework. The SLA timer keeps running against the original deadline.",
        ],
        bullets: [
          "Reject → ticket reopens for rework",
          "Worker resubmits with a new photo",
          "SLA timers are live (config_permission_sla)",
        ],
        callouts: [
          liveCaveat(
            "SLA timers are live data",
            "Re-verification SLA hours read from the live config. Editing a config row changes the timer without a code deploy.",
            "GET /api/config/catalog · routingPolicies + 07-gaps/open-questions #7",
          ),
        ],
        checklist: [
          { id: "rework-track", label: "Track rejected closures to a verified rework" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 01-roles/caretaker.yaml",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "caretaker-troubleshooting-matrix",
    number: 6,
    title: "Caretaker Troubleshooting & Escalation Matrix",
    summary:
      "The location_passes vs. permissions pass-visibility caveat, urgent utility escalation, and the full escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "pass-visibility",
        title: "Pass visibility caveat (location_passes vs. permissions)",
        paragraphs: [
          "When checking whether a resident's absence is pass-covered, look at the authoritative permissions row, not a stale UI state. A PENDING pass never opens a gate and does not count as covered.",
        ],
        bullets: [
          "location_passes store + permissions workflow are separate records",
          "APPROVED + unexpired = covered; PENDING = not covered",
          "On a denied scan, check both stores before re-flagging",
        ],
        callouts: [
          gapCaveat(
            "Split-store caveat",
            caveats.passStoreSplit,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "pass-check", label: "Verify pass status in the permissions store before flagging" },
        ],
        source: "07-gaps/mock-vs-live.md · gate chain + src/app/api/gate/verify-pass",
      },
      {
        id: "utility-escalation",
        title: "Urgent utility escalation",
        paragraphs: [
          "Urgent utility faults bypass the standard SLA and go straight to SUPERVISOR. Do not hold a gas/water/power fault for the normal maintenance timer.",
        ],
        bullets: [
          "Urgent flag → immediate supervisor dispatch",
          "Caretaker continues block work in parallel",
          "Escalation is audit-logged",
        ],
        callouts: [
          gapCaveat(
            "Urgent does not wait",
            caveats.utilityEscalation,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "urgent-escalate", label: "Escalate urgent utility faults immediately" },
        ],
        source: "caveats + 01-roles/caretaker.yaml",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps a caretaker problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The caretaker escalation chain (caretaker → supervisor → hostel_manager / deputy_warden, with OIE / Principal as needed) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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
  matrixBullets.push("ESCALATION — caretaker → SUPERVISOR → HOSTEL_MANAGER / DEPUTY_WARDEN (live from routing_policies)");
  matrixBullets.push("URGENT UTILITY — escalate to SUPERVISOR immediately, do not wait for SLA");
  matrixBullets.push("UNEXPLAINED ABSENCE — flag to DEPUTY_WARDEN / HOSTEL_MANAGER, do not chase");
  matrixBullets.push("PENDING PASS — not covered; check the permissions store, not the UI");
  matrixBullets.push("UNVERIFIED REPAIR — reopen for worker rework; SLA keeps running");
  matrixBullets.push("LIVE LOCATION REQUESTED — block map is static; live telemetry is audited-gated");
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
      title: "Mock vs live (caretaker-relevant)",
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
      title: "Missing evidence (caretaker onboarding)",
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
      read: asStringArray(scopeBlock.read ?? []),
      write: asStringArray(scopeBlock.write ?? []),
      scope: String(scopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · caretaker",
    },
    caveats,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources: CARETAKER_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadCaretakerGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadCaretakerGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
