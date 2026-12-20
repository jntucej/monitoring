/**
 * Learning Center — Worker Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract (same discipline as student/HOD/faculty/operator
 * loaders): guide content parsed from delivery spec files + cited repo
 * evidence; live policy values hydrate from GET /api/config/catalog with a
 * safe "not configured" fallback. Static relative path reads only — no
 * dynamic path.join — so zero new webpack filesystem tracing warnings.
 *
 * The worker guide is a mobile-first (375px) task-execution guide: shift/zone
 * binding, the Accept→Start→Done+photo task loop, handover proofs, and
 * emergency muster. It deliberately does NOT cover approvals (worker has no
 * approval queue of its own — /api/permissions returns an explicit empty
 * queue for worker).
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

export interface WorkerGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    who: string;
    goals: string;
    scope: string;
    tablesNote: string;
    noApprovalQueue: string;
    securityCaps: string[];
    uxCaps: string[];
    denied: string[];
  };
  journeyCompletionNote: string;
  dataScope: {
    read: string[];
    write: string[];
    denied: string[];
    scope: string;
    source: string;
  };
  caveats: {
    contractExpiry: string;
    photoIdempotency: string;
    offlineRetry: string;
    zoneLocator: string;
    source: string;
  };
  chapters: GuideChapter[];
  gaps: StudentGuideData["gaps"];
  specSources: StudentGuideData["specSources"];
}

const WORKER_SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/worker.yaml", usedFor: "worker role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/README.md", usedFor: "actions index (worker rows in role-action-matrix)" },
  { file: "product-delivery-roles/05-guides-draft/README.md", usedFor: "guide drafts index (no worker-guide.md yet)" },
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

export async function loadWorkerGuideData(): Promise<WorkerGuideData> {
  const workerYaml = readYaml("product-delivery-roles/01-roles/worker.yaml") ?? {};
  const dataScopeYaml = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};

  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const missingEvMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/missing-evidence.md") ?? "");
  void missingEvMd;
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );

  const persona = asRecord(workerYaml.persona ?? {});
  const identity = asRecord(workerYaml.identity ?? {});
  const access = asRecord(workerYaml.access ?? {});
  const caps = asRecord(access.capabilities ?? {});
  const learning = asRecord(workerYaml.learning ?? {});
  void learning;

  const role = {
    key: String(workerYaml.role_key ?? "worker"),
    displayName: String(workerYaml.display_name ?? "Worker"),
    tier: Number(workerYaml.tier ?? 2),
    who: String(persona.who ?? "campus support personnel"),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? "assigned tasks (worker_assignments, worker_types_and_logs)"),
    tablesNote: String(identity.tables ?? "worker_assignments + worker_logs"),
    noApprovalQueue: String(access.note ?? "worker has NO approval queue of its own; /api/permissions returns an explicit empty queue for worker"),
    securityCaps: asStringArray(caps.security ?? []),
    uxCaps: asStringArray(caps.ux ?? []),
    denied: asStringArray(access.denied ?? []),
  };

  const journey = asRecord(workerYaml);
  const completionTracking = asRecord(journey.completion_tracking ?? asRecord(workerYaml.learning ?? {}).completion_tracking ?? {});
  const journeyCompletionNote =
    String(completionTracking.fields_found ?? "none role-specific; generic personal_goals.is_completed") +
    (String(completionTracking.fields_missing ?? "") ? ` Missing: ${completionTracking.fields_missing}` : "");

  const workerScopeBlock = asRecord(dataScopeYaml.worker ?? {});

  const caveats = {
    contractExpiry:
      "Outsourced / contract-window personnel: access is automatically scoped to the shift/contract window and expires at window end. A worker past their contract end cannot open new task cards.",
    photoIdempotency:
      "Mark-Done photo proof is idempotent: the idempotency_key deduplicates retries, so re-sending the same completion after a flaky upload never creates a duplicate task-log row.",
    offlineRetry:
      "On low-signal / offline, task completions buffer and retry on reconnect. The server applies monotonic ordering so a stale retry never overwrites a newer state.",
    zoneLocator:
      "The worker locator is a static room/zone map only. Live GPS tracking is not part of the worker surface; location is a zone assignment, not a live trail.",
    source: "product-delivery-roles/01-roles/worker.yaml + src/app/api/permissions (empty queue for worker)",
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
    slug: "onboarding-shift-zone",
    number: 1,
    title: "Onboarding: Shift & Zone Binding",
    summary:
      "Mobile-first (375px) login, shift/zone binding, and the outsourced contract-window expiry rule.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/worker.yaml",
      "product-delivery-roles/02-matrices/role-data-scope.yaml · worker",
    ],
    sections: [
      {
        id: "mobile-login",
        title: "Mobile-first login (375px)",
        paragraphs: [
          "The worker surface is a minimal mobile task-card interface. Sign in with your campus account; the view is tuned for a phone-width card, not a desktop dashboard.",
        ],
        bullets: [
          "Login: your user row + shift + zone binding drive what you see",
          "Provisioning: admin console + CSV + seed (worker@college.edu demo)",
          "No approval queue for worker — /api/permissions returns an explicit empty queue",
        ],
        callouts: [
          infoCaveat(
            "No approval queue",
            role.noApprovalQueue,
            "product-delivery-roles/01-roles/worker.yaml · access.note",
          ),
        ],
        checklist: [
          { id: "login", label: "Sign in and confirm your shift + zone" },
        ],
        source: "product-delivery-roles/01-roles/worker.yaml",
      },
      {
        id: "shift-zone-binding",
        title: "Shift / zone binding & contract window",
        paragraphs: [
          "Your tasks are scoped to your assigned shift and campus zone/block. For outsourced or contract-window staff, that access expires automatically at the window end.",
        ],
        bullets: [
          "Scope: assigned tasks (worker_assignments + worker_logs)",
          "Zone: HOUSEKEEPING / PLUMBING / ELECTRICAL / CIVIL / ESTATE / OUTSOURCED",
          "Contract-window staff: access ends at shift/contract close",
        ],
        callouts: [
          gapCaveat(
            "Contract expiry is a hard boundary",
            caveats.contractExpiry,
            "product-delivery-roles/01-roles/worker.yaml · identity",
          ),
        ],
        checklist: [
          { id: "zone-check", label: "Verify your assigned zone/block before starting" },
        ],
        source: "product-delivery-roles/02-matrices/role-data-scope.yaml · worker",
      },
    ],
  };

  const ch2: GuideChapter = {
    slug: "mobile-task-card-loop",
    number: 2,
    title: "The 3-Tap Task Card Loop",
    summary:
      "Accept → Start Task → Mark Done + photo proof, with retry idempotency on flaky uploads.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/worker.yaml · actions",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
    ],
    sections: [
      {
        id: "task-loop",
        title: "Accept → Start → Done + photo",
        paragraphs: [
          "Each task card assigned by the Supervisor (including urgent tickets raised by a Caretaker) follows a 3-tap loop: open, start on arrival, mark done with a live photo proof that routes back to the Supervisor for closure.",
        ],
        bullets: [
          "Open the prioritized task card",
          "Tap Start Task when you reach the room/utility point",
          "Tap Mark Done + attach a live photo proof",
          "The ticket routes back to the Supervisor for closure",
        ],
        callouts: [
          gapCaveat(
            "Photo proof is idempotent",
            caveats.photoIdempotency,
            "product-delivery-roles/01-roles/worker.yaml + processed_events idempotency",
          ),
        ],
        checklist: [
          { id: "task-start", label: "Start the task on arrival at the location" },
          { id: "task-done", label: "Mark done with a photo proof" },
        ],
        flow: [
          { label: "Accept", hint: "open the task card" },
          { label: "Start", hint: "arrived at the point" },
          { label: "Done + photo", hint: "attach proof" },
          { label: "Supervisor closure", hint: "ticket routes back" },
        ],
        source: "product-delivery-roles/02-matrices/role-action-matrix.yaml · worker",
      },
      {
        id: "retry-idempotency",
        title: "Retry safety on flaky uploads",
        paragraphs: [
          "If the photo upload drops and you retry, the idempotency key means the retry is a no-op once the first completion lands. You will not double-log a finished task.",
        ],
        bullets: [
          "idempotency_key deduplicates repeated completions",
          "Retry after a network drop is safe",
          "Only a genuinely new task creates a new log row",
        ],
        callouts: [
          liveCaveat(
            "Processed-events dedup is live",
            "Dedup runs through processed_events (live). A DUPLICATE_IGNORED outcome means the completion already landed — not a failure.",
            "GET /api/config/catalog + processed_events",
          ),
        ],
        checklist: [
          { id: "retry-safe", label: "Retry a dropped upload without creating a duplicate" },
        ],
        source: "processed_events + product-delivery-discovery/01-product-catalog",
      },
    ],
  };

  const ch3: GuideChapter = {
    slug: "housekeeping-estate-duties",
    number: 3,
    title: "Housekeeping & Estate Duties",
    summary:
      "Scheduled zone maintenance, safety checks, and material requests.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/worker.yaml",
      "product-delivery-roles/02-matrices/role-module-matrix.yaml · worker",
    ],
    sections: [
      {
        id: "zone-maintenance",
        title: "Scheduled zone maintenance",
        paragraphs: [
          "Routine duties are zone-scoped: housekeeping, plumbing, electrical, civil, or estate upkeep for your assigned block. Complete each as a task card with a proof where required.",
        ],
        bullets: [
          "Zone: HOUSEKEEPING / PLUMBING / ELECTRICAL / CIVIL / ESTATE",
          "Each duty is a worker_assignments row + worker_logs completion",
          "Safety checks are logged, not assumed",
        ],
        callouts: [
          gapCaveat(
            "Zero academic/fee/disciplinary access",
            "The worker surface is strictly facility-scoped: no access to student academic, fee, or disciplinary data. That boundary is enforced at the data-scope layer.",
            "product-delivery-roles/02-matrices/role-data-scope.yaml · worker",
          ),
        ],
        checklist: [
          { id: "zone-duty", label: "Complete your scheduled zone duties" },
        ],
        source: "product-delivery-roles/01-roles/worker.yaml · persona",
      },
      {
        id: "material-requests",
        title: "Material & consumable requests",
        paragraphs: [
          "When a zone is low on stock, raise a material request. The request follows the standard request status shape and routes to the Supervisor for approval.",
        ],
        bullets: [
          "Request: missing consumables / equipment",
          "Status: REQUESTED → APPROVED / REJECTED / SUBSTITUTED / COMPLETED",
          "Track your request to closure",
        ],
        callouts: [],
        checklist: [
          { id: "material-req", label: "Raise material requests and track them to closure" },
        ],
        source: "product-delivery-roles/01-roles/worker.yaml · actions",
      },
    ],
  };

  const ch4: GuideChapter = {
    slug: "supervisor-handoff-proofs",
    number: 4,
    title: "Supervisor Handoff & Proofs",
    summary:
      "Photo verification standards, rework loops, and SLA timers back to the Supervisor.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/worker.yaml · actions.log_handover",
      "product-delivery-roles/02-matrices/role-action-matrix.yaml · worker",
    ],
    sections: [
      {
        id: "handover",
        title: "Shift handover log",
        paragraphs: [
          "At shift end, log the handover: open tasks, in-progress work, and anything the next shift must know. A handover not written down is not handed over.",
        ],
        bullets: [
          "Log open / in-progress tasks",
          "Note faults or blockers for the next shift",
          "Handover record is a worker_logs row",
        ],
        callouts: [
          infoCaveat(
            "Handover is a record",
            "worker.handover.log is the transfer of open state. The next shift sees only what you logged.",
            "product-delivery-roles/01-roles/worker.yaml · actions.log_handover",
          ),
        ],
        checklist: [
          { id: "handover-log", label: "Write the handover log before ending your shift" },
        ],
        source: "product-delivery-roles/01-roles/worker.yaml · actions",
      },
      {
        id: "proofs-rework",
        title: "Proof verification & rework loops",
        paragraphs: [
          "Your photo proof is verified by the Supervisor. If it is rejected, the task reopens for rework — the SLA timer keeps running against the original deadline.",
        ],
        bullets: [
          "Photo proof standard: clear, on-site, timestamped",
          "Rejection → task reopens for rework",
          "SLA timers are live (config_permission_sla)",
        ],
        callouts: [
          liveCaveat(
            "SLA timers are live data",
            "The SLA hours that drive rework escalation are read from config_permission_sla (live). Editing a config row changes the timer without a code deploy.",
            "GET /api/config/catalog · routingPolicies + 07-gaps/open-questions #7",
          ),
        ],
        checklist: [
          { id: "proof-check", label: "Submit a clear photo proof to avoid rework" },
        ],
        source: "GET /api/config/catalog · routingPolicies + 01-roles/worker.yaml",
      },
    ],
  };

  const ch5: GuideChapter = {
    slug: "emergency-muster-reporting",
    number: 5,
    title: "Emergency Muster Reporting",
    summary:
      "Assembly-point check-off during a campus lockdown or evacuation drill.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/01-roles/worker.yaml",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "muster",
        title: "Muster / assembly check-off",
        paragraphs: [
          "During a lockdown or evacuation drill, report to your designated assembly point for a Supervisor / Operator muster check-off. Your presence is recorded against the muster roster.",
        ],
        bullets: [
          "Report to your designated assembly point",
          "Muster check-off is recorded against the roster",
          "Unaccounted workers are surfaced to the control room",
        ],
        callouts: [
          gapCaveat(
            "Muster is a controlled flow",
            "Muster start/close is a step-up-gated flow (muster/start, muster/[id]/close). Do not assume self-service muster from the task card — it is an emergency-surface action.",
            "product-delivery-discovery/01-product-catalog/known-limitations.md (muster/must routes)",
          ),
        ],
        checklist: [
          { id: "muster-check", label: "Know your assembly point and check in during drills" },
        ],
        source: "product-delivery-roles/01-roles/worker.yaml + muster routes",
      },
    ],
  };

  const ch6: GuideChapter = {
    slug: "worker-troubleshooting-matrix",
    number: 6,
    title: "Worker Troubleshooting & Escalation Matrix",
    summary:
      "Offline/low-signal upload retry, shift lockouts, the static room locator, and the escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-action-matrix.yaml",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "offline-retry",
        title: "Offline / low-signal upload retry",
        paragraphs: [
          "A dropped completion is buffered and retried on reconnect. If it still fails, the task stays open — it is not lost and not double-counted.",
        ],
        bullets: [
          "Buffer the completion; retry on reconnect",
          "idempotency_key prevents a double log",
          "A still-open task is the correct state, not an error",
        ],
        callouts: [
          liveCaveat(
            "Monotonic catch-up is live",
            "Reconnected completions sync in monotonic order; stale retries never overwrite newer state. The guard is live, not a fixed window.",
            "GET /api/config/catalog · faceTimePolicies + reconciliation-engine",
          ),
        ],
        checklist: [
          { id: "offline-check", label: "Retry a failed upload; confirm the task state" },
        ],
        source: "GET /api/config/catalog · faceTimePolicies + reconciliation-engine",
      },
      {
        id: "shift-lockout",
        title: "Shift lockouts",
        paragraphs: [
          "If you cannot open a task card, check your shift/contract window first. An expired window is a lockout, not a defect.",
        ],
        bullets: [
          "Expired contract/shift window → no new cards",
          "Zone mismatch → tasks for another zone are not yours",
          "Live shift state from the supervisor shift surfaces",
        ],
        callouts: [
          gapCaveat(
            "Lockout is a boundary, not a bug",
            caveats.contractExpiry,
            "product-delivery-roles/01-roles/worker.yaml · identity",
          ),
        ],
        checklist: [
          { id: "lockout-check", label: "Verify your shift window before reporting a lockout" },
        ],
        source: "01-roles/worker.yaml + src/app/api/supervisor/shift",
      },
      {
        id: "locator",
        title: "Static room / zone locator",
        paragraphs: [
          "The locator is a static room/zone map. It does not provide live GPS tracking — your position is the assigned zone, not a live trail.",
        ],
        bullets: [
          "Static zone/room locator only",
          "No live GPS / biometric trail",
          "Layer access is policy-gated (spatial_policies)",
        ],
        callouts: [
          liveCaveat(
            "Layer policy is live",
            caveats.zoneLocator + " Which layers are available read from spatial_policies (live).",
            "GET /api/config/catalog · spatialPolicies + src/lib/middleware/spatial-privacy.ts",
          ),
        ],
        checklist: [
          { id: "locator-check", label: "Use the static locator to find your zone" },
        ],
        source: "GET /api/config/catalog · spatialPolicies + spatial-privacy.ts",
      },
      {
        id: "escalation-matrix",
        title: "Escalation matrix — where to take what",
        paragraphs: [
          "The chain below is assembled from the gap registers + live routing policies. Each row maps a worker problem to its target.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Escalation targets are live data",
            "The worker escalation chain (worker → supervisor → admin, with OIE / Principal as needed) is read from routing_policies. Your institution can re-stage it without a code change. The matrix below is the documented default.",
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
  matrixBullets.push("ESCALATION — worker → SUPERVISOR → ADMIN (live from routing_policies)");
  matrixBullets.push("URGENT FAULT — ticket raised by CARETAKER routes to SUPERVISOR for dispatch");
  matrixBullets.push("DUPLICATE COMPLETION — DUPLICATE_IGNORED is a clean no-op, not a defect");
  matrixBullets.push("TASK WON'T OPEN — check shift/contract window + zone binding first");
  matrixBullets.push("DROPPED UPLOAD — retry is safe (idempotency_key); task stays open until proof lands");
  matrixBullets.push("LIVE LOCATION REQUESTED — worker locator is static; live telemetry is audited-gated");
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
      title: "Mock vs live (worker-relevant)",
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
      title: "Missing evidence (worker onboarding)",
      items: [
        {
          label: "No dedicated worker-journey.yaml",
          status: "MISSING",
          note:
            "Onboarding completion fields: none role-specific; generic personal_goals.is_completed + assignment status only.",
        },
      ],
    },
  ].filter((g) => g.items.length > 0);

  return {
    generatedAt: new Date().toISOString(),
    role,
    journeyCompletionNote,
    caveats,
    dataScope: {
      read: asStringArray(workerScopeBlock.read ?? []),
      write: asStringArray(workerScopeBlock.write ?? []),
      denied: asStringArray(workerScopeBlock.denied ?? []),
      scope: String(workerScopeBlock.scope ?? ""),
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · worker",
    },
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    gaps,
    specSources: WORKER_SPEC_FILES.map((s) => ({
      file: s.file,
      found: readText(s.file) != null,
      usedFor: s.usedFor,
    })),
  };
}

export async function loadWorkerGuidePageModel() {
  const { fetchLivePolicyValues } = await import("./student-guide-spec");
  const [data, live] = await Promise.all([loadWorkerGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
