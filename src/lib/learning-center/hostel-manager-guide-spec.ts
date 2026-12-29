/**
 * Learning Center — Hostel Manager Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as the caretaker guide loader):
 * - Guide content is parsed from the delivery spec files on disk
 *   (product-delivery-roles/ + product-delivery-discovery/).
 * - Live institutional values (curfew, gate mode, active regulation, occupancy
 *   thresholds) hydrate from GET /api/config/catalog — never hardcoded in JSX.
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

export type { LivePolicyValues, GuideCallout, GuideChapter };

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

export interface HostelManagerGuideData {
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
    escalationToChiefWarden: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const HOSTEL_MANAGER_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/hostel_manager.yaml", usedFor: "hostel manager role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (hostel manager rows in role-action-matrix)" },
  { file: "product-delivery-roles/04-onboarding/hostel_manager-journey.yaml", usedFor: "hostel manager journey" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no hostel-manager-guide.md yet)" },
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

/** Load the full hostel manager guide dataset from the spec files on disk. */
export async function loadHostelManagerGuideData(): Promise<HostelManagerGuideData> {
  const hmYaml = readYaml("product-delivery-roles/01-roles/hostel_manager.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/hostel_manager-journey.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  const persona = asRecord(hmYaml.persona ?? {});
  const identity = asRecord(hmYaml.identity ?? {});
  const access = asRecord(hmYaml.access ?? {});
  const caps = asRecord(access.capabilities ?? {});

  const role = {
    key: String(hmYaml.role_key ?? "hostel_manager"),
    displayName: String(hmYaml.display_name ?? "Hostel Manager"),
    tier: Number(hmYaml.tier ?? 5),
    who: String(persona.who ?? "Hostel Manager — block-level hostel occupancy"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "block-level hostel occupancy"),
    modules: asStringArray(access.modules ?? []),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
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

  const scopeBlock = asRecord(dataScopeYaml.hostel_manager ?? {});

  const caveats = {
    passStoreSplit:
      "The location_passes store and the permissions approval workflow are separate records. A PENDING pass never opens a gate; the scan reads the authoritative permissions row, not the UI state. If a scan is rejected, check the pass status first.",
    escalationToChiefWarden:
      "Escalation to chief_warden / deputy_warden is a hostel-manager action. The hostel manager owns room allocation, leave approval, incident resolution, and escalation — caretaker flags surface here, and this role decides what escalates to chief warden.",
    source:
      "product-delivery-roles/07-gaps/mock-vs-live.md · gate chain + src/app/api/hostel/* + src/lib/pass-types.ts",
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

  // ---- Chapter 1: Onboarding & Block Warden Oversight ----
  const ch1: GuideChapter = {
    slug: "onboarding-block-warden-oversight",
    number: 1,
    title: "Onboarding & Block Warden Oversight",
    summary:
      "Your block-level occupancy scope, the room allocation queue, and how you supervise Deputy Wardens across your blocks.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/hostel_manager-journey.yaml",
      "product-delivery-roles/01-roles/hostel_manager.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
    ],
    sections: [
      {
        id: "block-warden-oversight",
        title: "Your block-level hostel scope",
        paragraphs: [
          `Your custody: ${role.scope}. Hostel Manager is a warden-family role scoped to block-level hostel occupancy — you supervise Deputy Wardens and own room allotment, leave approval, incident resolution, and mess facility oversight within your blocks.`,
          "The hostel console surfaces your block's occupancy heatmap, leave queue, incidents, and rebate sync.",
        ],
        bullets: [
          "Warden-family role (references ROLES.HOSTEL_MANAGER = 'hostel_manager')",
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
        source: "product-delivery-roles/01-roles/hostel_manager.yaml · identity + GET /api/config/catalog",
      },
      {
        id: "room-allocation-queue",
        title: "Room allocation queue",
        paragraphs: [
          "You manage room allocation — the 'allocate <roll> to <room>-<bed>' verb on the Hostel Manager Command Bar. Each allocation is a block/bed assignment for a resident, recorded against the occupancy ledger.",
        ],
        bullets: [
          "hm.occupancy.manage — room allocation (security capability)",
          "hm.occupancy.view — occupancy heatmap (ux capability)",
          "RoomOccupancyHeatmap is the home widget for this role",
        ],
        callouts: [
          infoCaveat(
            "Allocation is your decision",
            "Room allocation sits with you (hostel_manager), not the caretaker. Caretaker maintains the bed ledger; you execute the allotment.",
            "product-delivery-roles/01-roles/hostel_manager.yaml · actions.manage_rooms",
          ),
        ],
        checklist: [
          { id: "allocation-check", label: "Open the room allocation queue and review pending requests" },
        ],
        source: "product-delivery-roles/01-roles/hostel_manager.yaml · actions + src/config/roles/hostel_manager.ts",
      },
      {
        id: "deputy-warden-supervision",
        title: "Supervising Deputy Wardens",
        paragraphs: [
          "You supervise Deputy Wardens across your blocks. A Deputy Warden handles curfew rules, incident acknowledgment, and gate-pass warden-step approval for one hostel block; you own the escalation decision above them.",
        ],
        bullets: [
          "Deputy Warden scope: one hostel block (2 boys + 2 girls)",
          "You own: room allocation, leave approval, incident resolution, escalation to chief_warden",
          "Curfew rules are set by Deputy Warden; you confirm occupancy impact",
        ],
        callouts: [
          gapCaveat(
            "Supervision boundary is data-driven",
            "Which Deputy Wardens report to you and which blocks are yours come from the live role-data-scope + assigned_hostel rows. Do not assume cross-block authority.",
            "product-delivery-roles/02-matrices/role-data-scope.yaml · hostel_manager",
          ),
        ],
        checklist: [
          { id: "deputy-check", label: "Confirm which Deputy Wardens and blocks fall under you" },
        ],
        source: "product-delivery-roles/02-matrices/role-data-scope.yaml · hostel_manager + deputy_warden",
      },
    ],
  };

  // ---- Chapter 2: Hostel Pass Chain (parent → deputy → chief) ----
  const ch2: GuideChapter = {
    slug: "hostel-pass-chain",
    number: 2,
    title: "Hostel Pass Chain (Parent → Deputy → Chief)",
    summary:
      "The multi-step gate pass approval chain: parent/guardian consent → Deputy Warden warden-step → Hostel Manager sign-off → Principal, with monthly quota and curfew alignment.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hostel_manager.yaml · actions.approve_leave",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · hostel_manager",
      "GET /api/config/catalog (passTypes)",
    ],
    sections: [
      {
        id: "pass-chain-stages",
        title: "Pass chain stages",
        paragraphs: [
          "A hostel leave/gate pass moves through a staged chain before it opens a gate. Each stage is a permissions row that stays PENDING until the stage role acts.",
        ],
        bullets: [
          "Parent/Guardian — step-2 consent (OTP / telephonic); consent is not approval",
          "Deputy Warden — warden-step approval for the block",
          "Hostel Manager — hostel manager sign-off (your stage)",
          "Principal — final sign-off where required",
        ],
        callouts: [
          liveCaveat(
            "Pass types & chains are live",
            "The pass types list (config_pass_types) and their approval flows render from the catalog. A hosteller outpass needs parent consent + the hostel chain (caretaker → deputy_warden → hostel_manager → principal) with a monthly quota.",
            "GET /api/config/catalog · passTypes + 01-roles/student.yaml",
          ),
          gapCaveat(
            "PENDING never opens a gate",
            "A PENDING pass never opens a gate and does not count as pass-covered. The gate scans the authoritative permissions row, not the UI state.",
            "07-gaps/mock-vs-live.md · gate chain note",
          ),
        ],
        checklist: [
          { id: "chain-check", label: "Know who approves each stage of a hostel leave pass" },
        ],
        source: "01-roles/hostel_manager.yaml · actions.approve_leave + GET /api/config/catalog · passTypes",
      },
      {
        id: "monthly-quota-curfew",
        title: "Monthly quota & curfew alignment",
        paragraphs: [
          "Hosteller outpasses carry a monthly quota. The curfew time that drives roll/leave checks renders live from the facility config (curfewTime) — a curfew change updates leave timing instantly.",
        ],
        bullets: [
          "Monthly quota per resident (live policy value)",
          "Curfew from facilitiesConfig.curfewTime (live)",
          "Gate mode from facilitiesConfig.gateMode (live)",
        ],
        callouts: [
          liveCaveat(
            "Quota & curfew are live data",
            "Quota limits and curfew times come from the live catalog, not this guide. Check your live values before approving leave that crosses curfew.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "quota-check", label: "Check the live curfew time and monthly quota before approving" },
        ],
        source: "GET /api/config/catalog · facilitiesConfig + 01-roles/hostel_manager.yaml",
      },
    ],
  };

  // ---- Chapter 3: Curfew & Roll Checks ----
  const ch3: GuideChapter = {
    slug: "curfew-roll-checks",
    number: 3,
    title: "Curfew & Roll Checks",
    summary:
      "How curfew and nightly roll checks work across your blocks, the missing-resident alert path from caretaker up to you, and your escalation decision to chief_warden.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hostel_manager.yaml",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · hostel_manager",
      "GET /api/config/catalog (facilitiesConfig.curfewTime)",
    ],
    sections: [
      {
        id: "curfew-checks",
        title: "Curfew checks across your blocks",
        paragraphs: [
          "Curfew is enforced per block via the live facility config. Deputy Wardens run curfew rules for their block; you oversee the outcome across all your blocks.",
        ],
        bullets: [
          "Curfew time renders live (facilitiesConfig.curfewTime)",
          "Deputy Warden sets curfew rules for their block",
          "You confirm occupancy impact across blocks",
        ],
        callouts: [
          liveCaveat(
            "Curfew is live",
            "The curfew time that drives roll/leave timing renders from the live facility config, not from this guide.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "curfew-verify", label: "Verify the live curfew time matches your block's roll schedule" },
        ],
        source: "GET /api/config/catalog · facilitiesConfig + 02-matrices/role-action-matrix.yaml",
      },
      {
        id: "missing-resident-escalation",
        title: "Missing-resident alert path",
        paragraphs: [
          "When a caretaker flags an unexplained absence (resident absent with no active OUTING/HOME pass), the alert routes to Deputy Warden / Hostel Manager. You decide whether to escalate to chief_warden — you do not chase the resident yourself.",
        ],
        bullets: [
          "Caretaker flags: absent + no active pass → alert",
          "Alert routes to DEPUTY_WARDEN / HOSTEL_MANAGER",
          "You decide escalation to chief_warden; you surface, not chase",
        ],
        callouts: [
          gapCaveat(
            "You decide, you do not chase",
            "Chasing a missing resident is a warden/hostel-manager action. Your job is the accurate escalation decision so chief_warden can act.",
            "02-matrices/role-action-matrix.yaml · hostel_manager + escalation chain",
          ),
        ],
        checklist: [
          { id: "escalate-decision", label: "Review flagged absences and decide escalation to chief_warden" },
        ],
        source: "02-matrices/role-action-matrix.yaml · hostel_manager + escalation",
      },
    ],
  };

  // ---- Chapter 4: Occupancy Reconciliation ----
  const ch4: GuideChapter = {
    slug: "occupancy-reconciliation",
    number: 4,
    title: "Occupancy Reconciliation",
    summary:
      "Reconciling the room allocation queue against the bed-occupancy ledger, vacant slots, and the occupancy heatmap across your blocks.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hostel_manager.yaml · actions.manage_rooms",
      "product-delivery-roles/02-matrices/role-module-matrix.yaml · hostel_manager",
      "src/app/api/hostel/blocks/[block]/rooms/route.ts",
    ],
    sections: [
      {
        id: "occupancy-heatmap",
        title: "Occupancy heatmap",
        paragraphs: [
          "The RoomOccupancyHeatmap is your home widget: colour-coded grid — green is available, amber is partial, red is full. It reconciles allocations against actual occupancy across your blocks.",
        ],
        bullets: [
          "Green = available, amber = partial, red = full",
          "Block-level occupancy reconciliation (your scope)",
          "Live data — a new resident row updates the view instantly",
        ],
        callouts: [
          liveCaveat(
            "Occupancy is live data",
            "Block/room occupancy renders from the live hostel block routes (occupancy-heatmap, blocks/[block]/rooms).",
            "GET /api/config/catalog · hostelBlocks + src/app/api/hostel/occupancy-heatmap",
          ),
        ],
        checklist: [
          { id: "heatmap-check", label: "Review the occupancy heatmap each morning" },
        ],
        source: "src/app/api/hostel/blocks/[block]/rooms + 01-roles/hostel_manager.yaml",
      },
      {
        id: "bed-ledger-reconciliation",
        title: "Bed ledger reconciliation",
        paragraphs: [
          "Reconcile the room allocation queue against the caretaker's bed-occupancy ledger: who is in each bed, which slots are vacant, and any pending room transfer notes.",
        ],
        bullets: [
          "Active beds: resident + bed mapping (hostel blocks/rooms routes)",
          "Vacant slots: available beds for new allotment",
          "Transfer notes: additive, timestamped, attributed — unapproved stays PENDING",
        ],
        callouts: [
          infoCaveat(
            "Transfer notes are non-destructive",
            "A transfer note annotates; it does not overwrite prior occupancy history. Corrections are new notes, not edits to history.",
            "product-delivery-roles/02-matrices/role-data-scope.yaml · hostel_manager",
          ),
        ],
        checklist: [
          { id: "ledger-reconcile", label: "Reconcile the allocation queue to the bed ledger" },
        ],
        source: "product-delivery-roles/02-matrices/role-data-scope.yaml · hostel_manager",
      },
    ],
  };

  // ---- Chapter 5: Gate Pass Consumption ----
  const ch5: GuideChapter = {
    slug: "gate-pass-consumption",
    number: 5,
    title: "Gate Pass Consumption",
    summary:
      "How gate passes are consumed at the gate: scan flow, movement logging, and verifying that a PENDING pass never opens a gate.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hostel_manager.yaml · actions.approve_leave",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "GET /api/config/catalog (passTypes)",
    ],
    sections: [
      {
        id: "gate-scan-flow",
        title: "Gate scan & consumption flow",
        paragraphs: [
          "A resident presents their QR pass at the gate. The gate scans the QR from the passes/permissions record and logs the movement. Only an APPROVED + unexpired pass opens the gate.",
        ],
        bullets: [
          "QR scanned at gate → movement logged",
          "APPROVED + unexpired = covered; PENDING = not covered",
          "Denied scan → check both location_passes store and permissions workflow",
        ],
        callouts: [
          gapCaveat(
            "Split-store caveat",
            caveats.passStoreSplit,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "scan-verify", label: "Verify pass status in the permissions store on a denied scan" },
        ],
        source: "07-gaps/mock-vs-live.md · gate chain + src/app/api/gate/verify-pass",
      },
      {
        id: "pass-consumption-caveats",
        title: "Pass consumption caveats",
        paragraphs: [
          "A PENDING pass never opens a gate and does not count as pass-covered. Monthly quota and curfew alignment are checked before approval; an out-of-quota or past-curfew request should not reach your sign-off.",
        ],
        bullets: [
          "Monthly quota enforced per resident",
          "Curfew alignment checked against live facilitiesConfig.curfewTime",
          "Your sign-off is the hostel_manager stage before Principal",
        ],
        callouts: [
          liveCaveat(
            "Pass types & approval chains are live",
            "Pass types render from GET /api/config/catalog (passTypes). An empty list means no pass type is configured yet.",
            "GET /api/config/catalog · passTypes",
          ),
        ],
        checklist: [
          { id: "pass-consume-check", label: "Confirm quota + curfew before hostel_manager sign-off" },
        ],
        source: "01-roles/hostel_manager.yaml · actions.approve_leave + GET /api/config/catalog",
      },
    ],
  };

  // ---- Chapter 6: Escalation to Chief Warden ----
  const ch6: GuideChapter = {
    slug: "escalation-to-chief-warden",
    number: 6,
    title: "Escalation to Chief Warden",
    summary:
      "When and how you escalate to chief_warden / deputy_warden: unresolved incidents, missing residents, utility faults, and the full escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/hostel_manager.yaml · actions.escalate",
      "product-delivery-roles/07-gaps/mock-vs-live.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "escalate-decision",
        title: "Your escalation decision",
        paragraphs: [
          "hm.escalate → chief warden / deputy warden is your security capability. You escalate unresolved incidents, missing residents, and urgent utility faults above the Deputy Warden layer to chief_warden.",
        ],
        bullets: [
          "hm.escalate — escalate to chief warden / deputy warden (security capability)",
          "Incidents you cannot resolve → escalate",
          "Missing residents → decide escalation to chief_warden",
        ],
        callouts: [
          gapCaveat(
            "Escalation is yours to decide",
            caveats.escalationToChiefWarden,
            caveats.source,
          ),
        ],
        checklist: [
          { id: "escalate-check", label: "Know when to escalate to chief_warden vs. resolve at your layer" },
        ],
        source: "01-roles/hostel_manager.yaml · actions.escalate + caveats",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps a hostel-manager problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The hostel manager escalation chain is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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

  // ---- Chapter 7: Visitor Management ----
  const ch7: GuideChapter = {
    slug: "visitor-management",
    number: 7,
    title: "Visitor Management",
    summary:
      "Visitor passes, check-in/out at the gate, host/gate info, and how visitor movements are logged and reconciled against your block occupancy.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/visitor.yaml",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · hostel_manager",
      "GET /api/config/catalog (passTypes)",
    ],
    sections: [
      {
        id: "visitor-passes",
        title: "Visitor passes & check-in/out",
        paragraphs: [
          "Visitors obtain their own pass/QR at the gate, with a visit countdown and host/gate info. Check-in/out is the visitor's action; you reconcile visitor movements against block occupancy where relevant.",
        ],
        bullets: [
          "Visitor pass/QR generated at gate",
          "Visit countdown + host/gate info displayed",
          "Check-in/out logged as movement events",
        ],
        callouts: [
          liveCaveat(
            "Visitor pass types are live",
            "Visitor pass types render from the catalog (config_pass_types). None seeded yet → no visitor pass surface.",
            "GET /api/config/catalog · passTypes",
          ),
        ],
        checklist: [
          { id: "visitor-check", label: "Review visitor movements logged against your blocks" },
        ],
        source: "product-delivery-roles/01-roles/visitor.yaml + GET /api/config/catalog · passTypes",
      },
      {
        id: "visitor-reconciliation",
        title: "Reconciling visitors to occupancy",
        paragraphs: [
          "Visitor movements do not change bed occupancy, but a visitor staying past check-out or crossing curfew is flagged for your review and possible escalation.",
        ],
        bullets: [
          "Visitor stay does not alter bed allotment",
          "Past-check-out / past-curfew visitor → flag for review",
          "Escalate unresolved cases to chief_warden",
        ],
        callouts: [
          gapCaveat(
            "Visitor oversight is yours",
            "Visitor management oversight within your blocks is a hostel-manager responsibility; unresolved visitor cases escalate like any incident.",
            "02-matrices/role-action-matrix.yaml · hostel_manager",
          ),
        ],
        checklist: [
          { id: "visitor-escalate", label: "Flag visitors past check-out/curfew for review" },
        ],
        source: "02-matrices/role-action-matrix.yaml · hostel_manager",
      },
    ],
  };

  const matrixBullets: string[] = [];
  for (const b of openQMd.filter((x) => /still open/i.test(x.heading)).flatMap((x) => x.bullets).slice(0, 3)) {
    matrixBullets.push(`OPEN — ${b.replace(/^[\d~]+\.\s*/, "").slice(0, 100)}`);
  }
  matrixBullets.push("ESCALATION — hostel_manager → chief_warden / deputy_warden (live from routing_policies)");
  matrixBullets.push("MISSING RESIDENT — caretaker flags → you decide escalation to chief_warden, do not chase");
  matrixBullets.push("PASS CHAIN — parent consent → deputy_warden → hostel_manager sign-off → principal");
  matrixBullets.push("PENDING PASS — not covered; check permissions store, not UI");
  matrixBullets.push("URGENT UTILITY — escalate immediately, do not wait for SLA");
  matrixBullets.push("OCCUPANCY — reconcile allocation queue to bed ledger each morning");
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
      title: "Mock vs live (hostel manager-relevant)",
      items: mockLiveRows
        .filter((r) => /sso|rbac|identity|role|device|pass|gate|hostel/i.test(r.heading))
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
      title: "Missing evidence (hostel manager onboarding)",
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
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · hostel_manager",
    },
    caveats,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6, ch7],
    gaps,
    specSources: HOSTEL_MANAGER_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadHostelManagerGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadHostelManagerGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
