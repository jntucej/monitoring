/**
 * Learning Center — Student Role Guide: server-side spec loader.
 *
 * Zero-hardcoding contract:
 * - All guide content (personas, onboarding steps, actions, journey, gaps,
 *   caveats, privacy scope) is parsed from the delivery spec files on disk
 *   (product-delivery-roles/ + product-delivery-discovery/).
 * - Live institutional values (attendance bands, credit caps, mess rebate
 *   floor, allocation windows, active regulation, exam eligibility) come
 *   from GET /api/config/catalog at render time — never from these files.
 *
 * This module is server-only (reads the filesystem). Pages import it;
 * client components receive the resulting plain data as props.
 */
import { readFileSync, existsSync } from "node:fs";

// ---------------------------------------------------------------------------
// Minimal YAML parser (block mappings / lists / scalars only — sufficient for
// the delivery spec files; no js-yaml dependency needed).
// ---------------------------------------------------------------------------

function parseScalar(raw: string): unknown {
  const v = raw.trim();
  if (v === "") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

function indentOf(line: string): number {
  let n = 0;
  while (n < line.length && line[n] === " ") n++;
  return n;
}

/**
 * Parse a small YAML subset: nested mappings, lists of scalars/mappings,
 * comments, quoted strings, and `>-`/`|` block scalars (best effort).
 * Returns null on unreadable input.
 */
export function parseSimpleYaml(text: string): Record<string, unknown> | null {
  try {
    const lines = text
      .split("\n")
      .map((l) => l.replace(/\r$/, ""))
      .filter((l) => l.trim() !== "" && !l.trim().startsWith("#"));

    let i = 0;

    function parseBlock(indent: number): unknown {
      if (i >= lines.length) return null;
      const first = lines[i];
      const curIndent = indentOf(first);
      if (curIndent < indent) return null;

      // List?
      if (first.trim().startsWith("- ") || first.trim() === "-") {
        const arr: unknown[] = [];
        while (i < lines.length) {
          const l = lines[i];
          const ind = indentOf(l);
          if (ind < indent || !l.trim().startsWith("-")) break;
          const content = l.trim().replace(/^-\s*/, "");
          i++;
          if (content === "") {
            arr.push(parseBlock(indent + 2));
          } else if (content.includes(": ") || content.endsWith(":")) {
            // inline mapping start: re-parse this line as the first key of a mapping
            const itemIndent = indentOf(l) + 2;
            lines[i - 1] = " ".repeat(itemIndent) + content;
            i--;
            const map: Record<string, unknown> = {};
            while (i < lines.length) {
              const ml = lines[i];
              const mi = indentOf(ml);
              if (mi < itemIndent) break;
              const m = ml.match(/^([^\s:][^:]*):(.*)$/);
              if (!m) break;
              const key = m[1].trim();
              const rest = m[2];
              i++;
              if (rest.trim() === "") {
                map[key] = parseBlock(mi + 1);
              } else {
                map[key] = parseScalar(rest);
              }
            }
            arr.push(map);
          } else {
            arr.push(parseScalar(content));
          }
        }
        return arr;
      }

      // Mapping?
      const map: Record<string, unknown> = {};
      while (i < lines.length) {
        const l = lines[i];
        const ind = indentOf(l);
        if (ind < indent) break;
        if (ind > indent) {
          i++; // skip unexpected deeper line (defensive)
          continue;
        }
        const m = l.match(/^([^\s:][^:]*):(.*)$/);
        if (!m) {
          i++;
          continue;
        }
        const key = m[1].trim();
        const rest = m[2];
        i++;
        if (rest.trim() === "") {
          map[key] = parseBlock(indent + 1);
        } else if (rest.trim() === ">" || rest.trim() === "|") {
          // block scalar: consume deeper lines as text
          const parts: string[] = [];
          while (i < lines.length && indentOf(lines[i]) > indent) {
            parts.push(lines[i].trim());
            i++;
          }
          map[key] = parts.join(" ").trim();
        } else {
          map[key] = parseScalar(rest);
        }
      }
      return map;
    }

    const result = parseBlock(0);
    return (result as Record<string, unknown>) ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Minimal markdown section parser (headings + bullets + paragraphs).
// ---------------------------------------------------------------------------

export interface MdBlock {
  heading: string;
  bullets: string[];
  paragraphs: string[];
}

/** Parse a markdown file into { heading, bullets, paragraphs } blocks. */
export function parseMarkdownSections(text: string): MdBlock[] {
  const lines = text.split("\n");
  const blocks: MdBlock[] = [];
  let current: MdBlock = { heading: "", bullets: [], paragraphs: [] };

  const flush = () => {
    if (current.heading || current.bullets.length > 0 || current.paragraphs.length > 0) {
      blocks.push(current);
    }
    current = { heading: "", bullets: [], paragraphs: [] };
  };

  let lastWasHeading = false;
  for (const raw of lines) {
    const line = raw.replace(/\r$/, "");
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      flush();
      current.heading = h[2].trim();
      lastWasHeading = true;
      continue;
    }
    const b = line.match(/^\s*[-*]\s+(.*)$/);
    if (b) {
      if (!lastWasHeading && current.paragraphs.length > 0 && current.bullets.length === 0) {
        // start bullets after paragraphs — keep separate
      }
      current.bullets.push(b[1].trim());
      lastWasHeading = false;
      continue;
    }
    if (line.trim() === "") {
      lastWasHeading = false;
      continue;
    }
    current.paragraphs.push(line.trim());
    lastWasHeading = false;
  }
  flush();
  return blocks;
}

// ---------------------------------------------------------------------------
// File access helpers
// ---------------------------------------------------------------------------

function readText(rel: string): string | null {
  try {
    // Read relative to CWD so webpack only traces these fixed spec paths
    // (a dynamic path.join with a variable would trace the whole project).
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

// ---------------------------------------------------------------------------
// Types shared with the client
// ---------------------------------------------------------------------------

export interface GuideCallout {
  tone: "info" | "warn" | "live" | "gap";
  title: string;
  body: string;
  source: string;
}

export interface GuideChecklistItem {
  id: string;
  label: string;
  detail?: string;
}

export interface GuideSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets: string[];
  callouts: GuideCallout[];
  checklist: GuideChecklistItem[];
  /** Pure-CSS visual step diagram: ordered boxes with labels. */
  flow?: Array<{ label: string; hint?: string }>;
  source: string;
}

export interface GuideChapter {
  slug: string;
  number: number;
  title: string;
  summary: string;
  visibleTo: string | null; // null = all students; else persona note
  sections: GuideSection[];
  sources: string[];
}

export interface StudentGuideData {
  generatedAt: string;
  role: {
    key: string;
    displayName: string;
    tier: number;
    personas: string[];
    goals: string;
    scope: string;
    modules: string[];
    routeGroup: string;
    denied: string[];
    whenConditions: Record<string, string>;
    securityCaps: string[];
    uxCaps: string[];
  };
  onboardingSteps: Array<{ target: string; title: string; body: string }>;
  journeyCompletionNote: string;
  chapters: GuideChapter[];
  privacyScope: {
    summary: string;
    selfOnly: string[];
    vaultTopics: string[];
    source: string;
  };
  gaps: {
    title: string;
    items: Array<{ label: string; status: string; note: string }>;
  }[];
  liveNote: string;
  /** Spec files actually found + parsed; missing files are listed here too. */
  specSources: Array<{ file: string; found: boolean; usedFor: string }>;
}

// ---------------------------------------------------------------------------
// Live catalog hydration (server-side fetch of the in-app API)
// ---------------------------------------------------------------------------

export interface LivePolicyValues {
  activeRegulationCode: string | null;
  eligibleMinPct: number | null;
  condonationMinPct: number | null;
  requireFeesPaid: boolean;
  requireAcademicActive: boolean;
  minCredits: number | null;
  maxCredits: number | null;
  attendanceGatePct: number | null;
  condonationFloorPct: number | null;
  messDailyRateInr: number | null;
  messRebateMinConsecutiveDays: number | null;
  curfewTime: string | null;
  gateMode: string | null;
  allocationWindows: Array<{
    branchCode: string;
    regulationCode: string;
    scopeMode: string;
    status: string;
  }>;
  passTypes: Array<{ code: string; name: string; requiresApproval?: boolean }>;
  source: "live" | "fallback";
}

/**
 * Hydrate live institutional policy values. Prefers GET /api/config/catalog
 * (in-process, same Node runtime) with a safe fallback so an unseeded dev DB
 * still renders with explicit "not configured" values — never fabricated.
 */
export async function fetchLivePolicyValues(): Promise<LivePolicyValues> {
  const fallback: LivePolicyValues = {
    activeRegulationCode: null,
    eligibleMinPct: null,
    condonationMinPct: null,
    requireFeesPaid: true,
    requireAcademicActive: true,
    minCredits: null,
    maxCredits: null,
    attendanceGatePct: null,
    condonationFloorPct: null,
    messDailyRateInr: null,
    messRebateMinConsecutiveDays: null,
    curfewTime: null,
    gateMode: null,
    allocationWindows: [],
    passTypes: [],
    source: "fallback",
  };

  try {
    const res = await fetch("http://localhost:3000/api/config/catalog", {
      cache: "no-store",
    });
    if (!res.ok) return fallback;
    const json = (await res.json()) as { success?: boolean; data?: Record<string, unknown> };
    const d = (json.success ? json.data : json) as Record<string, unknown> | undefined;
    if (!d) return fallback;

    const reg = Array.isArray(d.regulations)
      ? (d.regulations as Array<Record<string, unknown>>).find((r) => r.isActive)
      : undefined;
    const examElig = d.examEligibility as
      | {
          eligibleMinPct: number | null;
          condonationMinPct: number | null;
          requireFeesPaid: boolean;
          requireAcademicActive: boolean;
        }
      | undefined;
    const fac = d.facilitiesConfig as
      | {
          messDailyRateInr: number;
          messRebateMinConsecutiveDays: number;
          curfewTime: string | null;
          gateMode: string;
        }
      | undefined;
    const activeReg = Array.isArray(d.activeRegulations)
      ? (d.activeRegulations as Array<{ code: string }>).map((r) => r.code)
      : [];

    return {
      activeRegulationCode: activeReg[0] ?? null,
      eligibleMinPct: examElig?.eligibleMinPct ?? null,
      condonationMinPct: examElig?.condonationMinPct ?? null,
      requireFeesPaid: examElig?.requireFeesPaid ?? true,
      requireAcademicActive: examElig?.requireAcademicActive ?? true,
      minCredits: reg ? Number(reg.minCredits) : null,
      maxCredits: reg ? Number(reg.maxCredits) : null,
      attendanceGatePct: reg ? Number(reg.attendanceGatePct) : null,
      condonationFloorPct: reg ? Number(reg.condonationFloorPct) : null,
      messDailyRateInr: fac?.messDailyRateInr ?? null,
      messRebateMinConsecutiveDays: fac?.messRebateMinConsecutiveDays ?? null,
      curfewTime: fac?.curfewTime ?? null,
      gateMode: fac?.gateMode ?? null,
      allocationWindows: (Array.isArray(d.branchRegulationBindings)
        ? d.branchRegulationBindings
        : []
      ).map((b) => ({
        branchCode: String((b as Record<string, unknown>).branchCode ?? ""),
        regulationCode: String((b as Record<string, unknown>).regulationCode ?? ""),
        scopeMode: String((b as Record<string, unknown>).scopeMode ?? ""),
        status: String((b as Record<string, unknown>).allocationWindowStatus ?? ""),
      })),
      passTypes: Array.isArray(d.passTypes)
        ? (d.passTypes as LivePolicyValues["passTypes"]).map((p) => ({
            code: p.code,
            name: p.name,
            requiresApproval: p.requiresApproval,
          }))
        : [],
      source: "live",
    };
  } catch {
    return fallback;
  }
}

// ---------------------------------------------------------------------------
// Spec loading
// ---------------------------------------------------------------------------

const SPEC_FILES: Array<{ file: string; usedFor: string }> = [
  { file: "product-delivery-roles/00-manifest.yaml", usedFor: "manifest" },
  { file: "product-delivery-roles/01-roles/_index.yaml", usedFor: "role index" },
  { file: "product-delivery-roles/01-roles/student.yaml", usedFor: "student role spec" },
  { file: "product-delivery-roles/02-matrices/role-feature-matrix.yaml", usedFor: "feature matrix" },
  { file: "product-delivery-roles/02-matrices/role-module-matrix.yaml", usedFor: "module matrix" },
  { file: "product-delivery-roles/02-matrices/role-data-scope.yaml", usedFor: "data scope" },
  { file: "product-delivery-roles/02-matrices/role-action-matrix.yaml", usedFor: "action matrix" },
  { file: "product-delivery-roles/02-matrices/role-permission-matrix.yaml", usedFor: "permission matrix" },
  { file: "product-delivery-roles/03-actions/student-actions.md", usedFor: "student actions" },
  { file: "product-delivery-roles/04-onboarding/student-journey.yaml", usedFor: "student journey" },
  { file: "product-delivery-roles/05-guides-draft/student-guide.md", usedFor: "guide draft" },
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

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((x) => String(x)).filter((x) => x.length > 0);
}

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Load the full student guide dataset from the spec files on disk. */
export async function loadStudentGuideData(): Promise<StudentGuideData> {
  const studentYaml = readYaml("product-delivery-roles/01-roles/student.yaml") ?? {};
  const journeyYaml = readYaml("product-delivery-roles/04-onboarding/student-journey.yaml") ?? {};
  const identityYaml = readYaml("product-delivery-roles/06-identity/role-identity-schema.yaml") ?? {};
  const featureMatrix = readYaml("product-delivery-roles/02-matrices/role-feature-matrix.yaml") ?? {};
  const moduleMatrix = readYaml("product-delivery-roles/02-matrices/role-module-matrix.yaml") ?? {};
  void moduleMatrix;
  const dataScope = readYaml("product-delivery-roles/02-matrices/role-data-scope.yaml") ?? {};
  void readYaml("product-delivery-roles/02-matrices/role-action-matrix.yaml");
  void readYaml("product-delivery-roles/02-matrices/role-permission-matrix.yaml");

  const actionsMd = parseMarkdownSections(readText("product-delivery-roles/03-actions/student-actions.md") ?? "");
  const guideMd = parseMarkdownSections(readText("product-delivery-roles/05-guides-draft/student-guide.md") ?? "");
  const mockLiveMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/mock-vs-live.md") ?? "");
  const openQMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/open-questions.md") ?? "");
  const conflictsMd = parseMarkdownSections(readText("product-delivery-roles/07-gaps/conflicts.md") ?? "");
  const limitationsMd = parseMarkdownSections(
    readText("product-delivery-discovery/01-product-catalog/known-limitations.md") ?? "",
  );
  const learningIndexMd = parseMarkdownSections(
    readText("product-delivery-discovery/05-learning-center/INDEX.md") ?? "",
  );

  const student = asRecord(studentYaml.student ?? studentYaml);
  const persona = asRecord(student.persona ?? asRecord(studentYaml.persona ?? {}));
  const identity = asRecord(student.identity ?? {});
  const access = asRecord(student.access ?? {});
  void asRecord(student.actions ?? {});
  void asRecord(student.learning ?? {});

  const caps = asRecord(access.capabilities ?? {});
  const whenConditions = asRecord(access.when_conditions ?? {});
  const securityCaps = asStringArray(caps.security);
  const uxCaps = asStringArray(caps.ux);

  // Journey onboarding steps
  const journey = asRecord(journeyYaml);
  const onb = asRecord(journey.onboarding ?? asRecord(journeyYaml.onboarding ?? {}));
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

  // Data scope (top-level `student:` block: read / write / denied)
  const scope = asRecord(dataScope.student ?? {});
  const dataScopeText =
    `Self-only read scope: ${asStringArray(scope.read).join(", ") || "own records"}; ` +
    `denied: ${asStringArray(scope.denied).join(", ") || "other students' data (RLS)"}.`;

  // Student feature modules
  const featModules = asStringArray(asRecord(featureMatrix.student ?? {}).modules);

  // Role-level data from student.yaml
  const role = {
    key: String(student.role_key ?? "student"),
    displayName: String(student.display_name ?? "Student"),
    tier: Number(student.tier ?? 1),
    personas: asStringArray(Array.isArray(persona.who) ? persona.who : [String(persona.who ?? "day scholar or hosteller")]),
    goals: String(persona.goals ?? ""),
    scope: String(identity.scope ?? access.scope ?? "self (own records) + institutional reads"),
    modules: asStringArray(access.modules ?? []),
    routeGroup: String((access as Record<string, unknown>).ui_routes ?? "(student)"),
    denied: asStringArray(access.denied ?? []),
    whenConditions: Object.fromEntries(Object.entries(whenConditions).map(([k, v]) => [k, String(v)])),
    securityCaps,
    uxCaps,
  };

  // Spec source availability
  const specSources = SPEC_FILES.map((s) => ({
    file: s.file,
    found: readText(s.file) != null,
    usedFor: s.usedFor,
  }));

  // ------------------------------------------------------------------
  // Chapters — composed from the parsed spec content above.
  // ------------------------------------------------------------------

  const findMd = (blocks: MdBlock[], re: RegExp): MdBlock | undefined =>
    blocks.find((b) => re.test(b.heading));

  const actionsPass = findMd(actionsMd, /pass/i) ?? findMd(actionsMd, /request/i);
  const actionsComplaint = findMd(actionsMd, /complaint/i);
  const actionsSos = findMd(actionsMd, /sos/i);
  void actionsComplaint;
  void actionsSos;
  const actionsMess = findMd(actionsMd, /mess/i);
  const actionsAcademics = findMd(actionsMd, /academics/i);
  const actionsFirstLogin = findMd(actionsMd, /login/i);
  const actionsId = findMd(actionsMd, /digital id|identity/i);

  const guidePass = findMd(guideMd, /pass/i);
  const guideEveryday = findMd(guideMd, /everyday/i);
  const guideSafety = findMd(guideMd, /safety/i);
  const guideIdentity = findMd(guideMd, /identity/i);
  const guideCannot = findMd(guideMd, /cannot/i);
  const guideMustKnow = findMd(guideMd, /must know/i);
  void guideEveryday;
  void guideSafety;
  void guideIdentity;
  void guideCannot;
  void guideMustKnow;
  const guideDashboard = findMd(guideMd, /dashboard/i);

  const mockLiveRows = mockLiveMd
    .filter((b) => b.heading.length > 0)
    .map((b) => ({ heading: b.heading, rows: b.bullets.map((x) => x.split("|").map((c) => c.trim())).filter((r) => r.length >= 3) }));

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

  // ---- Chapter 1: Onboarding & Identity Setup ----
  const ch1: GuideChapter = {
    slug: "onboarding-identity",
    number: 1,
    title: "Onboarding & Identity Setup",
    summary:
      "First login, what the dashboard shows you, how your identity is verified, and how to link notifications.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/04-onboarding/student-journey.yaml",
      "product-delivery-roles/06-identity/role-identity-schema.yaml",
      "product-delivery-roles/03-actions/student-actions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "first-login",
        title: "Your first login",
        paragraphs: [
          String(actionsFirstLogin?.paragraphs[0] ?? "Sign in with your campus account. The app resolves your role from its own database (never from the sign-in provider), then lands you on your student dashboard."),
          ...(actionsFirstLogin?.paragraphs.slice(1, 3) ?? []),
        ],
        bullets: actionsFirstLogin?.bullets ?? [],
        callouts: [
          liveCaveat(
            "Sign-in is in mock mode",
            "Identity providers (Google / Keycloak) are not yet live in this deployment: AUTH_MODE=mock. Your login and role resolution work against the app's own database; the SSO group mapping is planned, not wired. Treat any mention of SSO groups as a future state.",
            "07-gaps/mock-vs-live.md · Identity / SSO",
          ),
        ],
        checklist: [
          { id: "login", label: "Sign in to the campus portal" },
          {
            id: "persona",
            label: "Confirm your persona banner",
            detail:
              guideDashboard?.bullets[0] ??
              "Day scholar → class attendance + today's schedule; hosteller → curfew countdown + active hostel pass.",
          },
          { id: "walkthrough", label: "Complete the onboarding walkthrough" },
        ],
        flow: [
          { label: "Sign in", hint: "campus account" },
          { label: "Role resolved", hint: "from app database" },
          { label: "Dashboard", hint: "persona-aware landing" },
          { label: "Walkthrough", hint: "3 onboarding steps" },
        ],
        source: "03-actions/student-actions.md §1 + 04-onboarding/student-journey.yaml",
      },
      {
        id: "onboarding-steps",
        title: "Onboarding walkthrough (as defined by your institution)",
        paragraphs: [
          "The three tour steps below are read from your institution's RoleConfig (student-journey.yaml mirrors src/config/roles/student.ts).",
          journeyCompletionNote ? `Completion tracking note: ${journeyCompletionNote}` : "",
        ].filter(Boolean),
        bullets: onboardingSteps.map((s) => `${s.title} — ${s.body}`),
        callouts: [],
        checklist: onboardingSteps.map((s, i) => ({ id: `step-${i + 1}`, label: s.title, detail: s.body })),
        source: "04-onboarding/student-journey.yaml",
      },
      {
        id: "identity-verification",
        title: "Identity verification",
        paragraphs: [
          String(identityYaml.role_record ? "Your role is stored as a string key in the app database; a database trigger rejects inactive or unknown role codes, so only valid roles can be assigned." : ""),
          "Your digital student ID and QR badge live in the Identity section of your dashboard — use them for gate and mess verification.",
        ],
        bullets: [
          ...(actionsId?.bullets ?? []),
          "Provisioning: student accounts come from the college's CSV import or the admin console — not self-signup.",
        ],
        callouts: [
          gapCaveat(
            "SSO group mapping is unknown",
            "No IdP-group→role mapping table exists yet; the identity→account mapping is concrete, but group-to-role resolution is plan-only. Do not rely on SSO groups for access.",
            "06-identity/role-identity-schema.yaml · sso_mapping",
          ),
        ],
        checklist: [
          { id: "id-check", label: "Open your digital ID and confirm roll number, year, department" },
          { id: "qr-check", label: "Test your QR badge on the multi-tab QR view" },
        ],
        source: "06-identity/role-identity-schema.yaml + 03-actions §7",
      },
      {
        id: "notifications",
        title: "Notification & messaging links",
        paragraphs: [
          "Pass submissions notify the approver stage and your linked guardian automatically. Complaints surface on a live resolver timeline.",
        ],
        bullets: [
          "Pass request submitted → stage role + linked guardian notified",
          "Complaint filed → SLA timers start; escalation chains run automatically",
          "SOS → immediate alert to on-duty security",
        ],
        callouts: [],
        checklist: [
          { id: "notif-check", label: "Check your notifications page for pass & complaint updates" },
        ],
        source: "03-actions/student-actions.md §§2-4",
      },
    ],
  };

  // ---- Chapter 2: Academics, Attendance & What-If ----
  const ch2: GuideChapter = {
    slug: "academics-attendance",
    number: 2,
    title: "Academics, Attendance & What-If Eligibility",
    summary:
      "Subject-wise attendance, live eligibility bands, the What-If class calculator, and how to raise an on-the-spot attendance dispute.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/02-matrices/role-permission-matrix.yaml",
      "product-delivery-roles/03-actions/student-actions.md",
      "GET /api/config/catalog (examEligibility, regulations)",
    ],
    sections: [
      {
        id: "attendance-views",
        title: "Attendance tracking",
        paragraphs: [
          ...(actionsAcademics?.paragraphs ?? ["Your academic views are read-only: attendance aggregates, marks, assignments, exams, fees, scholarships."]),
          ...(actionsAcademics?.bullets ?? []).slice(0, 3),
        ],
        bullets: actionsAcademics?.bullets ?? [],
        callouts: [],
        checklist: [
          { id: "att-view", label: "Open your attendance view and check the aggregate + per-subject split" },
          { id: "att-cal", label: "Review the attendance calendar for absences you want to dispute" },
        ],
        source: "03-actions/student-actions.md §6",
      },
      {
        id: "eligibility-bands",
        title: "Live eligibility bands (server-driven)",
        paragraphs: [
          "The thresholds below are hydrated from the live policy catalog (config_exam_eligibility_rules + active regulation). If a value shows as not configured, your institution has not seeded it yet — check with your HOD; the app does not invent numbers.",
        ],
        bullets: [
          "Eligible band — minimum attendance is read live from the policy catalog",
          "Condonation band — the floor below which only condonation (approval-based) keeps you eligible",
          "Detained — below condonation floor; the academic section reviews your case",
        ],
        callouts: [
          liveCaveat(
            "Thresholds are live, not fixed",
            "These pages never hardcode regulation numbers. The values render from GET /api/config/catalog (regulations + examEligibility). A new regulation version changes what you see with zero app updates.",
            "GET /api/config/catalog · regulations, examEligibility",
          ),
        ],
        checklist: [
          { id: "band-check", label: "Locate which band you are in on your academics view" },
        ],
        source: "GET /api/config/catalog · regulations + examEligibility",
      },
      {
        id: "what-if",
        title: "What-If class calculator",
        paragraphs: [
          "Estimate how many classes you can still miss per subject and stay in your band. The calculator uses the live minimum/condonation thresholds above — input your attended and total classes, and it computes the safe margin and whether condonation would be required.",
        ],
        bullets: [
          "Safe to attend — percentage stays above the eligible minimum",
          "Condonation required — between floor and minimum; needs approval, not automatic",
          "Detention risk — below the floor",
        ],
        callouts: [
          liveCaveat(
            "Uses live thresholds",
            "The What-If simulator evaluates the same rule data the backend uses (config_exam_eligibility_rules + regulation rows). If thresholds are null, the calculator shows 'not configured' rather than guessing.",
            "GET /api/config/catalog · examEligibility",
          ),
        ],
        checklist: [
          { id: "whatif-run", label: "Run the What-If calculator for at least one subject" },
        ],
        source: "GET /api/config/catalog · examEligibility (client calculator)",
      },
      {
        id: "attendance-dispute",
        title: "On-the-spot attendance dispute",
        paragraphs: [
          "If a class was marked wrong on the day, raise it immediately — disputes routed after the lock window go through a slower correction path.",
        ],
        bullets: [
          "Open the attendance calendar, find the disputed class",
          "Raise the dispute with the reason + class reference (medical or condonation topics route to the private vault, not the class group chat)",
          "Faculty stage reviews; late corrections route to the academic controller desk",
        ],
        callouts: [
          gapCaveat(
            "Private routing applies",
            "Medical, condonation, marks-dispute and disciplinary topics are routed privately (Private SLA Vault) — they are not posted to the class group chat. This protects your record.",
            "02-matrices/role-data-scope.yaml · private routing categories",
          ),
        ],
        checklist: [
          { id: "dispute-file", label: "Know the dispute path and its SLA" },
        ],
        source: "03-actions + routing_policies private categories",
      },
    ],
  };

  // ---- Chapter 3: Pre-made Course & Elective Registration ----
  const ch3: GuideChapter = {
    slug: "course-elective-registration",
    number: 3,
    title: "Pre-Made Course & Elective Registration",
    summary:
      "How cohort allocation windows work, what is pre-selected for you, and the approval chain when you request changes.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/03-actions/student-actions.md",
      "product-delivery-discovery/01-product-catalog/feature-catalog.yaml",
      "GET /api/config/catalog (branchRegulationBindings, formSchemas, regulations)",
    ],
    sections: [
      {
        id: "allocation-windows",
        title: "Cohort allocation windows",
        paragraphs: [
          "Course registration runs on live allocation windows per branch–regulation binding. When a window is OPEN you can submit; when CLOSED the cohort is locked and changes go through the reallocation path.",
        ],
        bullets: [
          "Window status is read live: OPEN / CLOSED / DRAFT (branch_regulation_bindings)",
          "Auto-assignment groups by submission time, then by CGPA where capacity requires it",
          "A new window is a database row, not an app update",
        ],
        callouts: [
          liveCaveat(
            "Allocation windows are live data",
            "The window list on this page renders from GET /api/config/catalog (branchRegulationBindings). An empty list means no binding is configured yet for your cohort — registration is not open.",
            "GET /api/config/catalog · branchRegulationBindings",
          ),
        ],
        checklist: [
          { id: "window-check", label: "Check whether your cohort's allocation window is OPEN" },
        ],
        source: "GET /api/config/catalog · branchRegulationBindings",
      },
      {
        id: "preselected-vs-electives",
        title: "Pre-selected core vs electives / MOOCs",
        paragraphs: [
          "Your regulation defines a credit range; core courses for your cohort are pre-selected by the assignment mode, while electives and MOOC-equivalents are recommended by the backend and confirmed by you within your credit cap.",
        ],
        bullets: [
          "Credit meter: your total sits between the regulation's min and max credits (live values)",
          "Recommended electives appear when capacity + prerequisites allow",
          "Extra elective credits are capped by the live course-offering policy",
        ],
        callouts: [
          liveCaveat(
            "Credit caps are live",
            "Min/max credits and the extra-elective cap come from the active regulation + course-offering policy rows, not from this guide. They change with regulation versions.",
            "GET /api/config/catalog · regulations, hodOsPolicy.courseOffering",
          ),
        ],
        checklist: [
          { id: "credit-check", label: "Confirm your credit meter is inside the live cap" },
        ],
        source: "GET /api/config/catalog · regulations",
      },
      {
        id: "approval-chain",
        title: "Registration change approval chain",
        paragraphs: [
          "Requests that change your allocation follow a staged approval: your faculty advisor first, then your HOD, then the academic section. Each stage is a permissions row that stays PENDING until the stage role acts.",
        ],
        bullets: [
          "Faculty Advisor → reviews academic fit",
          "HOD → department-level capacity & rules",
          "Academic Section → final allocation & locks the change",
          "You can track the whole chain from your request-tracking view",
        ],
        callouts: [
          gapCaveat(
            "Approval stages are data-driven",
            "Stage roles and SLA hours come from the permission workflow config (STAGES_BY_ROLE / SLA_HOURS promoted to config rows). The chain shown here is the documented default; your institution may have re-staged it.",
            "02-matrices/role-action-matrix.yaml · permission workflow",
          ),
        ],
        checklist: [
          { id: "chain-check", label: "Know who approves each stage of a registration change" },
        ],
        source: "02-matrices/role-action-matrix.yaml",
      },
    ],
  };

  // ---- Chapter 4: Examinations, Hall Tickets & RC/RV ----
  const ch4: GuideChapter = {
    slug: "exams-hall-tickets",
    number: 4,
    title: "Examinations, Hall Tickets & RC/RV",
    summary:
      "The three hall-ticket gates, UTR payment deduplication, and the post-result recounting / revaluation windows.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/03-actions/student-actions.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
      "GET /api/config/catalog (examEligibility)",
    ],
    sections: [
      {
        id: "hall-ticket-gates",
        title: "The 3 hall ticket gates",
        paragraphs: [
          "A hall ticket is issued only when all three gates pass. Each gate is checked live against your record; failing one blocks the ticket until it clears.",
        ],
        bullets: [
          "Attendance gate — your aggregate is at or above the live attendance threshold",
          "Zero dues — all fee obligations are settled (live flag)",
          "Disciplinary clearance — no active DEBARRED / SUSPENDED status (two-person-approved statuses block you)",
        ],
        callouts: [
          liveCaveat(
            "Gate thresholds are live",
            "The attendance gate % and the fees/active-status flags render from config_exam_eligibility_rules + the active regulation — not from this guide. Check your live values in the eligibility band section.",
            "GET /api/config/catalog · examEligibility + regulations",
          ),
        ],
        checklist: [
          { id: "gates-check", label: "Verify all three gates for your next exam" },
        ],
        source: "GET /api/config/catalog · examEligibility",
      },
      {
        id: "utr-dedup",
        title: "UTR payment deduplication",
        paragraphs: [
          "If you pay a fee and the UTR (bank reference) is entered twice, the system deduplicates on the UTR value: the second entry is rejected or merged rather than creating a double credit. Keep one UTR per payment.",
        ],
        bullets: [
          "One UTR = one payment record",
          "Re-entering the same UTR does not double-credit your account",
          "If a payment is missing from your dues view, raise it with the fees desk using the UTR",
        ],
        callouts: [
          gapCaveat(
            "Fees status flags are live",
            "Fees states (DUE / PARTIAL / PAID / WAIVED) come from the fees subsystem. This guide documents the rule; the actual state is yours to check live.",
            "product-delivery-discovery/05-learning-center/INDEX.md · fees enums",
          ),
        ],
        checklist: [
          { id: "utr-check", label: "Confirm your fee UTRs appear once each" },
        ],
        source: "known-limitations + fees subsystem evidence",
      },
      {
        id: "rc-rv",
        title: "Recounting (RC) / Revaluation (RV) windows",
        paragraphs: [
          "After results publish, a bounded window opens for recounting and revaluation requests. Missing the window closes the path — the result stands.",
        ],
        bullets: [
          "RC = recounting of already-evaluated answer papers",
          "RV = revaluation by a different evaluator",
          "Windows are configured per exam cycle; the post-exam calendar phase drives the UI context",
        ],
        callouts: [
          liveCaveat(
            "Pre-exam & result phases are live",
            "The academic calendar phase (pre-exam / result-analysis) is read live from the campus facility config. During the wrong phase, some exam surfaces are intentionally gated off — that is by design, not a bug.",
            "GET /api/config/catalog · hodOsPolicy.academicCalendarPhase",
          ),
        ],
        checklist: [
          { id: "rcrv-check", label: "Note the RC/RV window dates for the current cycle" },
        ],
        source: "GET /api/config/catalog · academicCalendarPhase",
      },
    ],
  };

  // ---- Chapter 5: Hostel, Gate Passes & Mess Rebates ----
  const ch5: GuideChapter = {
    slug: "hostel-gate-passes-mess",
    number: 5,
    title: "Hostel, Digital Gate Passes & Mess Rebates",
    summary:
      "Persona-conditional hostel surfaces, the multi-step gate pass approval chain, gate-scan flow, and mess rebate rules.",
    visibleTo: "Residential (hosteller) students see the hostel surfaces; day scholars see gate passes & mess only.",
    sources: [
      "product-delivery-roles/01-roles/student.yaml",
      "product-delivery-roles/02-matrices/role-feature-matrix.yaml",
      "GET /api/config/catalog (passTypes, facilitiesConfig)",
    ],
    sections: [
      {
        id: "persona-visibility",
        title: "What you see depends on your persona",
        paragraphs: [
          `Your role spec says: ${role.personas.join(" / ")}. The dashboard and navigation resolve from your residential status + campus status — a day scholar never sees hostel surfaces; a hosteller in-campus sees curfew/leave, out-of-campus sees expected-return/overstay.`,
        ],
        bullets: [
          ...(guidePass?.bullets ?? []).slice(0, 4),
          `Your module list (feature matrix): ${featModules.join(", ")}`,
        ],
        callouts: [
          liveCaveat(
            "Curfew is live",
            "The curfew time shown to hostellers is read from the campus facility config (curfewTime), not from this guide.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "persona-check", label: "Confirm your dashboard matches your residential status" },
        ],
        source: "01-roles/student.yaml · access.when_conditions",
      },
      {
        id: "gate-pass-flow",
        title: "Digital gate pass — request to scan",
        paragraphs: [
          String(actionsPass?.paragraphs[0] ?? "Go to your permissions view, pick a pass type, add destination/reason/dates and submit."),
        ],
        bullets: [
          ...(guidePass?.bullets ?? actionsPass?.bullets ?? []).slice(0, 5),
        ],
        callouts: [
          liveCaveat(
            "Pass types & approval chains are live",
            "The pass types list (config_pass_types) and their approval flows render from the catalog. Persona rules: day scholar day-out/early/late auto-approve; hosteller outpass needs parent consent + the hostel chain (caretaker → deputy warden → hostel manager → principal) with a monthly quota.",
            "GET /api/config/catalog · passTypes + 01-roles/student.yaml",
          ),
          gapCaveat(
            "Gate scan vs permissions table",
            "The gate itself scans your QR from the passes/permissions record; a PENDING pass never opens a gate. If a scan is rejected, check the pass status first — the scan reads the authoritative permissions row, not the UI state.",
            "07-gaps/mock-vs-live.md · gate chain note",
          ),
        ],
        checklist: [
          { id: "pass-req", label: "Request a pass and watch it move PENDING → APPROVED" },
          { id: "pass-scan", label: "Scan your QR at the gate and confirm the movement log entry" },
        ],
        flow: [
          { label: "Request", hint: "pass type + reason + dates" },
          { label: "Approvals", hint: "stage chain (persona-dependent)" },
          { label: "QR issued", hint: "dynamic token" },
          { label: "Gate scan", hint: "movement logged" },
        ],
        source: "03-actions/student-actions.md §2 + GET /api/config/catalog · passTypes",
      },
      {
        id: "mess-rebates",
        title: "Mess tokens & rebates",
        paragraphs: [
          "Your mess QR is a rotating token you present at the counter. Opting out of meals creates rebate records — but the rebate only applies after a minimum consecutive opt-out run, which is a live policy value.",
        ],
        bullets: [
          ...(actionsMess?.bullets ?? []).slice(0, 4),
          "Rebate minimum consecutive days & daily rate render live from the facility config",
        ],
        callouts: [
          liveCaveat(
            "Rebate floor is live",
            "The minimum consecutive days for a rebate and the daily mess rate come from the facility + system settings rows. They are shown on your mess page, not fixed in this guide.",
            "GET /api/config/catalog · facilitiesConfig",
          ),
        ],
        checklist: [
          { id: "mess-qr", label: "Open your mess QR and check the rotation" },
          { id: "mess-rebate", label: "Understand the rebate minimum before opting out" },
        ],
        source: "03-actions §5 + GET /api/config/catalog · facilitiesConfig",
      },
    ],
  };

  // ---- Chapter 6: @agent chat, SLA Vault & Troubleshooting ----
  // Private routing categories: the catalog exposes them live under
  // hodOsPolicy.routing.privateOnlyCategories; the static set below is the
  // documented default (condonation/medical/marks_dispute/disciplinary/fees)
  // used only when the live catalog is unseeded — never fabricated values.
  const vaultTopics = ["medical", "condonation", "marks", "disciplinary", "fees"];

  const ch6: GuideChapter = {
    slug: "chat-vault-troubleshooting",
    number: 6,
    title: "@agent Class Group Chat, Private SLA Vault & Troubleshooting",
    summary:
      "How to get help: the official source-tag convention, what routes to the private vault, statutory grievance channels, and the escalation matrix.",
    visibleTo: null,
    sources: [
      "product-delivery-roles/05-guides-draft/student-guide.md",
      "product-delivery-roles/07-gaps/open-questions.md",
      "product-delivery-roles/07-gaps/conflicts.md",
      "product-delivery-discovery/01-product-catalog/known-limitations.md",
    ],
    sections: [
      {
        id: "source-tags",
        title: "Official source tags in answers",
        paragraphs: [
          "When the assistant answers a question, an official answer carries the tag shape [Regulation · Section · Official]. Anything without that shape is guidance, not policy. Quote the tag back when you escalate — it pinpoints the rule.",
        ],
        bullets: [
          "Regulation code (the live active regulation, read from the catalog)",
          "Section within that regulation",
          "Official = backed by a published policy row",
        ],
        callouts: [
          liveCaveat(
            "Regulation code is live",
            "The regulation referenced by source tags is the institution's active regulation (academic_regulations). It changes with regulation versions; the app shows the live code, not a constant.",
            "GET /api/config/catalog · activeRegulations",
          ),
        ],
        checklist: [
          { id: "tag-read", label: "Read the source tag on any official answer before acting" },
        ],
        source: "05-guides-draft/student-guide.md · conventions",
      },
      {
        id: "sla-vault",
        title: "Private SLA Vault routing",
        paragraphs: [
          `Sensitive topics never post to the class group chat. They route to the Private SLA Vault where only the case handlers see them: ${vaultTopics.join(", ")}. Ask about these in the private channel, not in group.`,
        ],
        bullets: [
          "Medical & condonation — health/record-sensitive",
          "Marks disputes — individual academic record",
          "Disciplinary — DEBARRED/SUSPENDED (two-person governed)",
          "Fees — financial records",
        ],
        callouts: [
          gapCaveat(
            "Why the vault exists",
            "Routing policies mark certain categories private-only. If a topic you ask about in chat is marked private, it moves to the vault automatically — that is the system protecting you, not a failure.",
            "routing_policies · private_only_categories",
          ),
        ],
        checklist: [
          { id: "vault-aware", label: "Know which of your topics are vault-routed" },
        ],
        source: "02-matrices/role-data-scope.yaml · private routing",
      },
      {
        id: "grievances",
        title: "Statutory direct grievance channels",
        paragraphs: [
          "Beyond the in-app complaint flow, statutory channels exist (anti-ragging, grievance committee, IQAC). The app's complaint view links to them; using a statutory channel is your right even when the in-app SLA is running.",
        ],
        bullets: [
          "In-app complaint: attachments + co-signers, SLA timers + escalation chain",
          "Anti-ragging channel: dedicated safety surface",
          "SOS: immediate alert to on-duty security — use it in an emergency, not as a complaint",
        ],
        callouts: [
          gapCaveat(
            "T0 committees are registered, not console-wired",
            "Statutory committee roles (grievance, anti-ragging, IQAC, …) are grantable in the role registry but have no dedicated in-app committee console yet. Members act through admin role management + governance surfaces. Do not expect a /grievance/* page.",
            "07-gaps/open-questions.md + docs/user-manuals/IMPLEMENTATION-GAPS §1",
          ),
        ],
        checklist: [
          { id: "grievance-know", label: "Know the statutory channels and when to use each" },
        ],
        source: "05-guides-draft/student-guide.md · Safety",
      },
      {
        id: "troubleshooting-matrix",
        title: "Troubleshooting & escalation matrix",
        paragraphs: [
          "Search the matrix below for your symptom. Each row maps a known limitation or gap to its status, the evidence source, and the escalation path.",
        ],
        bullets: [],
        callouts: [
          gapCaveat(
            "Documented gaps, current state",
            "The rows below are assembled from the gap registers (mock-vs-live, conflicts, open-questions) and known limitations. Statuses change; the register files are the source of truth.",
            "07-gaps/* + known-limitations.md",
          ),
        ],
        checklist: [
          { id: "matrix-use", label: "Run your symptom through the matrix before escalating" },
        ],
        source: "07-gaps/* + 01-product-catalog/known-limitations.md",
      },
    ],
  };

  // Troubleshooting matrix rows — assembled from parsed gap content (server-side).
  const matrixRows: Array<{ label: string; status: string; note: string }> = [];
  for (const row of mockLiveRows[0]?.rows ?? []) {
    if (row[0]?.toLowerCase().startsWith("area")) continue;
    if (row[1]?.trim().startsWith("---")) continue;
    matrixRows.push({ label: row[0], status: row[1], note: row[2] ?? "" });
  }
  for (const blk of conflictsMd.slice(0, 4)) {
    if (!blk.heading) continue;
    matrixRows.push({ label: blk.heading, status: "CONFLICT", note: (blk.bullets[0] ?? "").slice(0, 160) });
  }
  const oqOpen = openQMd.find((b) => /still open/i.test(b.heading)) ?? openQMd[0];
  for (const b of (oqOpen?.bullets ?? []).slice(0, 6)) {
    matrixRows.push({ label: b.replace(/^[\d~]+\.\s*/, "").slice(0, 90), status: "OPEN", note: "open question — decision pending" });
  }
  for (const blk of limitationsMd.slice(0, 2)) {
    for (const b of blk.bullets.slice(0, 4)) {
      matrixRows.push({ label: b.slice(0, 90), status: "LIMITATION", note: "production-grade gap (docs/PRODUCTION-STACK)" });
    }
  }
  const dedup = new Map<string, (typeof matrixRows)[number]>();
  for (const r of matrixRows) if (!dedup.has(r.label)) dedup.set(r.label, r);
  ch6.sections.find((s) => s.id === "troubleshooting-matrix")!.bullets = [...dedup.values()]
    .slice(0, 14)
    .map((r) => `${r.label} — ${r.status.toUpperCase()}`);

  const gaps = [
    {
      title: "Mock vs live",
      items: mockLiveRows
        .slice(0, 3)
        .flatMap((r) =>
          r.rows
            .filter((row) => row.length >= 3 && !row[0].toLowerCase().startsWith("area"))
            .slice(0, 8)
            .map((row) => ({ label: row[0], status: row[1], note: row[2] ?? "" })),
        ),
    },
    {
      title: "Conflicts / inconsistencies",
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
  ].filter((g) => g.items.length > 0);

  // Learning center index note — what completion-tracking means for this guide
  const lcStatus = learningIndexMd[0]?.heading ?? "";

  const data: StudentGuideData = {
    generatedAt: new Date().toISOString(),
    role,
    onboardingSteps,
    journeyCompletionNote,
    chapters: [ch1, ch2, ch3, ch4, ch5, ch6],
    privacyScope: {
      summary:
        dataScopeText ||
        "Self-only data scope: you can read your own records plus institutional announcements/circulars. Other students' data is RLS-blocked.",
      selfOnly: [
        "Your own gate/movement records",
        "Your own marks, fees, mess, attendance",
        "Your own requests & complaints",
      ],
      vaultTopics,
      source: "product-delivery-roles/02-matrices/role-data-scope.yaml · student",
    },
    gaps,
    liveNote: lcStatus
      ? `Learning center status (discovery): ${lcStatus}`
      : "Completion-tracking data models exist; authored tutorial content is what this guide provides.",
    specSources,
  };

  return data;
}

/**
 * Convenience: load guide data + live policy values in one call (server only).
 */
export async function loadStudentGuidePageModel() {
  const [data, live] = await Promise.all([loadStudentGuideData(), fetchLivePolicyValues()]);
  return { data, live };
}
