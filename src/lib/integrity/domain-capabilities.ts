// src/lib/integrity/domain-capabilities.ts
// Shared capability handlers for /api/integrity/[domain]/* (CEJOS Phase B).
//
// One implementation, registry-driven (domains.ts): ten domains are DATA
// (entity table, rule families, relationship projection, owner role,
// correction links, dependents) — not ten endpoint codebases.
//
// Rules of the layer (spec §11/§12):
//   - summary/records/issues/owners/details/history/verify are READ-ONLY.
//   - scan persists findings into the governance ledger (integrity_issues +
//     events) via reconcileIntegrity — it never writes domain data.
//   - Bounded queries (LIMIT caps, per-domain rule scoping), no N+1.
//   - HOD/faculty/warden see only their scope; admin/sysadmin see all.

import { query } from "@/lib/postgres";
import { runIntegrityDetection, type IntegrityIssue } from "@/lib/integrity-center";
import {
  getDomain,
  type DomainDefinition,
  type DomainId,
  type RelationshipStatus,
} from "./domains";
import { reconcileIntegrity } from "./reconcile";
import { tablesForDomain } from "./table-registry";
import { verifyTriggerCaptured } from "./trigger-verify";
import type { AuthContext } from "@/lib/authContext";

export type Capability =
  | "summary"
  | "records"
  | "issues"
  | "owners"
  | "details"
  | "history"
  | "verify"
  | "scan"
  | "reconcile"
  | "tables";

export const CAPABILITIES: Capability[] = [
  "summary",
  "records",
  "issues",
  "owners",
  "details",
  "history",
  "verify",
  "scan",
  "reconcile",
  "tables",
];

export interface DomainQuery {
  page?: number;
  limit?: number;
  q?: string;
  status?: string;
  record?: string; // entity id for details/verify/history
  include?: string; // "relationships,issues,history"
}

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;

function pageOf(q: DomainQuery): number {
  return Math.max(1, Number(q.page ?? 1) || 1);
}
function limitOf(q: DomainQuery): number {
  return Math.min(Math.max(1, Number(q.limit ?? PAGE_SIZE) || PAGE_SIZE), MAX_PAGE_SIZE);
}

/**
 * Scope clause: HOD → own department (owner_scope), faculty → own records,
 * warden → own hostel block. Admin/sysadmin/dean/principal → unscoped.
 * baseWhere() carries no params, so $1..$n here are the query's first params.
 */
async function scopeClause(
  domain: DomainDefinition,
  auth: AuthContext,
): Promise<{ sql: string; params: unknown[] }> {
  if (["admin", "sysadmin", "dean", "principal"].includes(auth.role)) {
    return { sql: "", params: [] };
  }
  if (auth.role === "hod") {
    const r = await query<{ dept: string | null }>(
      `SELECT u.department_id::text AS dept FROM public.users u WHERE u.id = $1`,
      [auth.userId],
    );
    const dept = r.rows[0]?.dept;
    // HOD without a resolvable department sees nothing — no scope leakage.
    if (!dept) return { sql: " AND 1=0", params: [] };
    return { sql: " AND owner_scope = $1", params: [dept] };
  }
  if (auth.role === "faculty" && domain.id === "faculty") {
    return { sql: " AND entity_id = $1::uuid", params: [auth.userId] };
  }
  if (["hostel_manager", "deputy_warden"].includes(auth.role) && domain.id === "hostel") {
    // Wardens have no block column on users — their scope is the blocks they
    // supervise (hostel_rooms.warden_id).
    const r = await query<{ block: string }>(
      `SELECT DISTINCT block FROM public.hostel_rooms WHERE warden_id = $1::uuid AND block IS NOT NULL`,
      [auth.userId],
    );
    const blocks = r.rows.map((x) => x.block);
    if (blocks.length === 0) return { sql: " AND 1=0", params: [] };
    const phs = blocks.map((_, i) => `$${i + 1}`);
    return { sql: ` AND owner_scope = ANY(ARRAY[${phs.join(",")}]::text[])`, params: blocks };
  }
  // Unknown role combo: no scope expansion — see only system-routed issues.
  return { sql: " AND owner_role = 'sysadmin'", params: [] };
}

const OPEN_STATUSES = `status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`;

/**
 * Valid Postgres rule filter for a domain's rule families. `= ANY(ARRAY[...])`
 * (NOT `= ANY('a','b')` — that is a multiple-argument error). Domains with no
 * detectors match nothing — honest zero, not a guess.
 */
function ruleFilter(domain: DomainDefinition): string {
  const rules = domain.ruleIds;
  if (rules.length === 0) return "FALSE";
  return `rule = ANY(ARRAY[${rules.map((r) => `'${r}'`).join(",")}])`;
}

/**
 * Base WHERE for domain-scoped issue queries. baseWhere() carries NO
 * parameters (rule ids are inlined) so scope/page params line up at $1…
 */
function baseWhere(domain: DomainDefinition, statusFilter?: string): string {
  const open = statusFilter ? `status = '${statusFilter.replace(/'/g, "")}'` : OPEN_STATUSES;
  return `WHERE ${open} AND ${ruleFilter(domain)}`;
}

// ── summary ────────────────────────────────────────────────────────────────
export async function domainSummary(domain: DomainDefinition, auth: AuthContext) {
  const { sql, params } = await scopeClause(domain, auth);
  const where = baseWhere(domain) + sql;
  const run = (extra: string, cols = "severity, count(*)::int AS n") =>
    query<{ severity?: string; n: number; owner_role: string | null; ts: string | null }>(
      extra === "sev"
        ? `SELECT ${cols} FROM public.integrity_issues ${where} GROUP BY severity`
        : extra === "owner"
          ? `SELECT owner_role, count(*)::int AS n FROM public.integrity_issues ${where} GROUP BY owner_role ORDER BY 2 DESC`
          : `SELECT max(last_detected_at)::text AS ts FROM public.integrity_issues ${where}`,
      params,
    );
  const sev = await run("sev");
  const total = sev.rows.reduce((s, r) => s + (r.n ?? 0), 0);
  const byOwner = await run("owner");
  const lastScan = await run("ts");
  const ownerMap: Record<string, number> = {};
  for (const r of byOwner.rows) ownerMap[r.owner_role ?? "unowned"] = r.n ?? 0;
  return {
    domain: domain.id,
    openIssues: total,
    bySeverity: {
      critical: sev.rows.find((r) => r.severity === "critical")?.n ?? 0,
      high: sev.rows.find((r) => r.severity === "high")?.n ?? 0,
      medium: sev.rows.find((r) => r.severity === "medium")?.n ?? 0,
      low: sev.rows.find((r) => r.severity === "low")?.n ?? 0,
    },
    byOwner: ownerMap,
    lastScannedAt: lastScan.rows[0]?.ts ?? null,
    // Scoped by the caller's role (scopeClause); admin/sysadmin see the whole.
    authScoped: auth.role,
  };
}

// ── issues (paginated) ────────────────────────────────────────────────────
export async function domainIssues(domain: DomainDefinition, q: DomainQuery, auth: AuthContext) {
  const limit = limitOf(q);
  const page = pageOf(q);
  const { sql, params } = await scopeClause(domain, auth);
  const where = baseWhere(domain, q.status).replace("WHERE ", "WHERE ");
  const rows = await query<Record<string, unknown>>(
    `SELECT id, rule, entity_type, entity_id, severity, status, owner_role, owner_scope,
            detected_source, first_detected_at, last_detected_at, resolved_at,
            left(evidence::text, 400) AS evidence
       FROM public.integrity_issues
       ${where}${sql}
      ORDER BY severity ASC, last_detected_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  const totalRes = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.integrity_issues ${where}${sql}`,
    params,
  );
  return {
    domain: domain.id,
    page,
    limit,
    total: totalRes.rows[0]?.n ?? 0,
    issues: rows.rows,
  };
}

// ── records (distinct affected entities, paginated) ───────────────────────
export async function domainRecords(domain: DomainDefinition, q: DomainQuery, auth: AuthContext) {
  const limit = limitOf(q);
  const page = pageOf(q);
  const { sql, params } = await scopeClause(domain, auth);
  const where = baseWhere(domain);
  const rows = await query<Record<string, unknown>>(
    `SELECT entity_id, entity_type,
            min(first_detected_at) AS first_seen,
            max(last_detected_at) AS last_seen,
            count(*) FILTER (WHERE ${OPEN_STATUSES})::int AS open_count,
            string_agg(DISTINCT rule, ';') AS rules
       FROM public.integrity_issues
       ${where}${sql}
      GROUP BY entity_id, entity_type
      ORDER BY last_seen DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  const totalRes = await query<{ n: number }>(
    `SELECT count(DISTINCT entity_id)::int AS n FROM public.integrity_issues ${where}${sql}`,
    params,
  );
  return {
    domain: domain.id,
    page,
    limit,
    total: totalRes.rows[0]?.n ?? 0,
    records: rows.rows,
  };
}

// ── owners ────────────────────────────────────────────────────────────────
export async function domainOwners(domain: DomainDefinition, auth: AuthContext) {
  const { sql, params } = await scopeClause(domain, auth);
  const where = baseWhere(domain);
  const rows = await query<Record<string, unknown>>(
    `SELECT owner_role, owner_scope, count(*)::int AS open_count
       FROM public.integrity_issues
       ${where}${sql}
      GROUP BY 1, 2
      ORDER BY open_count DESC`,
    params,
  );
  return {
    domain: domain.id,
    defaultOwnerRole: domain.defaultOwnerRole,
    owners: rows.rows,
    workbenchRoles: domain.workbenchRoles,
  };
}

// ── details (rich inspection contract, spec §4) ───────────────────────────
export async function domainDetails(
  domain: DomainDefinition,
  entityId: string,
  q: DomainQuery,
  auth: AuthContext,
) {
  const include = new Set((q.include ?? "relationships,issues").split(",").map((s) => s.trim()));
  const where = baseWhere(domain);

  // Identity: best-effort projection from the entity table (bounded, no PII dump).
  let entity: Record<string, unknown> = { id: entityId };
  try {
    const idCol = domain.entityIdColumn;
    const r = await query<Record<string, unknown>>(
      `SELECT ${entityIdentityColumns(domain)} FROM public.${domain.entityTable}
        WHERE ${idCol}::text = $1 LIMIT 1`,
      [entityId],
    );
    if (r.rows[0]) entity = r.rows[0];
  } catch {
    // Unknown shape — degrade to id-only, never fail the whole inspection.
  }

  // Relationship statuses (from persisted issues for THIS entity).
  let relationships: Record<string, { status: RelationshipStatus; count: number; rules: string[] }> = {};
  if (include.has("relationships")) {
    const rel = await query<{ rule: string; status: string; n: number }>(
      `SELECT rule, status, count(*)::int AS n
         FROM public.integrity_issues
        WHERE entity_id = $1::uuid
          AND ${domain.ruleIds.map((r) => `'${r}'`).join(" OR ") || "FALSE"}
        GROUP BY 1, 2`,
      [entityId],
    );
    const open = rel.rows.filter((x) => x.status !== "RESOLVED").reduce((s, x) => s + x.n, 0);
    for (const relDef of domain.relationships) {
      const hits = rel.rows.filter((x) => relDef.rules.includes(x.rule));
      const openHits = hits.filter((x) => x.status !== "RESOLVED").length;
      relationships[relDef.key] = {
        status: openHits > 0 ? "MISSING" : hits.length > 0 ? "VALID" : "UNKNOWN",
        count: openHits,
        rules: relDef.rules,
      };
    }
  }

  // Open issues (optional include).
  let openIssues: unknown[] = [];
  if (include.has("issues")) {
    const iss = await query<Record<string, unknown>>(
      `SELECT id, rule, severity, status, owner_role, owner_scope, detected_source,
              last_detected_at, left(evidence::text, 400) AS evidence
         FROM public.integrity_issues
        WHERE entity_id = $1::uuid AND ${OPEN_STATUSES}
          AND (${domain.ruleIds.map((r) => `rule = '${r}'`).join(" OR ") || "FALSE"})
        ORDER BY severity ASC LIMIT 50`,
      [entityId],
    );
    openIssues = iss.rows;
  }

  // History (last change + last scan from the governance ledger).
  let history: { lastChanged: string | null; lastScanned: string | null } = {
    lastChanged: null,
    lastScanned: null,
  };
  if (include.has("history")) {
    const h = await query<{ changed: string | null; scanned: string | null }>(
      `SELECT max(updated_at)::text AS changed, max(last_detected_at)::text AS scanned
         FROM public.integrity_issues
        WHERE entity_id = $1::uuid`,
      [entityId],
    );
    history = { lastChanged: h.rows[0]?.changed ?? null, lastScanned: h.rows[0]?.scanned ?? null };
  }

  // Open-issue count (always — the hub pill needs it even without expand).
  const openCountRes = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.integrity_issues
      WHERE entity_id = $1::uuid AND ${OPEN_STATUSES}
        AND (${domain.ruleIds.map((r) => `rule = '${r}'`).join(" OR ") || "FALSE"})`,
    [entityId],
  );
  const anyOpen = openCountRes.rows[0]?.n ?? 0;
  return {
    domain: domain.id,
    entity,
    relationships,
    integrity: {
      status: anyOpen > 0 ? "ACTION_REQUIRED" : "HEALTHY",
      open_issues: anyOpen,
    },
    history,
    owner: {
      default_role: domain.defaultOwnerRole,
      workbench_roles: domain.workbenchRoles,
    },
    correction: {
      href: domain.correctionHref(entityId),
      note: "Correction happens on the existing configuration page — never in the integrity workbench.",
    },
  };
}

/** Minimal, per-domain identity projections (no unbounded row dumps). */
function entityIdentityColumns(domain: DomainDefinition): string {
  switch (domain.id) {
    case "students":
    case "faculty":
      return "id::text AS id, name, role, status, unique_id";
    case "departments":
      return "id::text AS id, code, name";
    case "classes":
      return "id::text AS id, department_id::text AS department_id, name, year, section";
    case "subjects":
      return "code AS id, label AS name, department_id::text AS department_id, is_active";
    case "timetables":
      return "id::text AS id, section_id::text AS section_id, day_of_week, period_no, room_code, is_active";
    case "periods":
      return "id::text AS id, class_id::text AS class_id, period_no, day_of_week, start_time, end_time";
    case "attendance":
      return "id::text AS id, person_id::text AS person_id, date, period_no, status";
    case "hostel":
      return "id::text AS id, student_id::text AS student_id, room_number, block, allotted_at, vacated_at";
    case "complaints":
      return "id::text AS id, complaint_number, status, current_owner_role, priority";
    default:
      return "id";
  }
}

// ── history (governance ledger) ───────────────────────────────────────────
export async function domainHistory(domain: DomainDefinition, q: DomainQuery, auth: AuthContext) {
  const limit = limitOf(q);
  const page = pageOf(q);
  const idFilter = q.record ? " AND i.entity_id = $1::uuid" : "";
  const rows = await query<Record<string, unknown>>(
    `SELECT i.rule, i.status, i.severity, e.event_type, e.actor_role,
            e.created_at, left(e.details::text, 300) AS details
       FROM public.integrity_issue_events e
       JOIN public.integrity_issues i ON i.id = e.issue_id
      WHERE ${ruleFilter(domain).replace("rule", "i.rule")}${idFilter}
      ORDER BY e.created_at DESC
      LIMIT $${q.record ? 2 : 1} OFFSET $${q.record ? 3 : 2}`,
    q.record ? [q.record, limit, (page - 1) * limit] : [limit, (page - 1) * limit],
  );
  return { domain: domain.id, record: q.record ?? null, page, limit, events: rows.rows };
}

// ── verify (single detector re-run, spec §9: never click-resolve) ─────────
export async function domainVerify(domain: DomainDefinition, entityId: string) {
  // Domains without detectors cannot be verified — say so, don't guess.
  if (domain.ruleIds.length === 0) {
    return {
      domain: domain.id,
      entity_id: entityId,
      clean: null,
      status: "NO_DETECTOR",
      open_rules: [] as string[],
      verifiedAt: new Date().toISOString(),
    };
  }
  const detected: IntegrityIssue[] = await runIntegrityDetection();
  const matchesEntity = (a: Record<string, unknown>): boolean =>
    a.facultyId === entityId ||
    a.userId === entityId ||
    a.studentId === entityId ||
    a.slotId === entityId ||
    a.recordId === entityId ||
    a.allotment === entityId ||
    JSON.stringify(a).includes(entityId);
  const stillOpen = detected.filter(
    (i) => domain.ruleIds.includes(i.issueId) && matchesEntity(i.affected as Record<string, unknown>),
  );
  return {
    domain: domain.id,
    entity_id: entityId,
    clean: stillOpen.length === 0,
    status: stillOpen.length === 0 ? "CLEAN" : "STILL_OPEN",
    open_rules: stillOpen.map((i) => i.issueId),
    verifiedAt: new Date().toISOString(),
  };
}

// ── tables (registry-driven table inventory + coverage, spec: Tables cap.) ──
//
// For each registry-registered table in the domain: exact row count, PK,
// relationship columns, detector coverage, LIVE-verified trigger capture,
// scoped open-issue count, last reconciliation, and derived coverage status.
// No fabricated zeros: an unavailable count is `null` + `count_unavailable`.

const IDENT_RE = /^[a-z_][a-z0-9_]*$/;

export async function domainTables(domain: DomainDefinition, auth: AuthContext) {
  const entries = tablesForDomain(domain.id);
  const names = [...new Set(entries.map((e) => e.name))].filter((n) => IDENT_RE.test(n));

  // Live-verify which of these tables ACTUALLY have an active capture trigger.
  let liveTriggers = new Set<string>();
  let triggerCheckFailed = false;
  if (names.length) {
    try {
      liveTriggers = await verifyTriggerCaptured(names);
    } catch {
      triggerCheckFailed = true; // report as unknown, not as "captured"
    }
  }

  // 1. Exact row counts — one UNION ALL over allowlisted, schema-qualified
  //    identifiers. A failure is surfaced, never silently zeroed.
  let counts = new Map<string, number | null>();
  let countsUnavailable = false;
  if (names.length) {
    const union = names
      .map((n) => `SELECT '${n}' AS t, count(*)::bigint AS n FROM public.${n}`)
      .join(" UNION ALL ");
    try {
      const r = await query<{ t: string; n: string }>(`${union} ORDER BY t`);
      for (const row of r.rows) counts.set(row.t, Number(row.n));
    } catch {
      countsUnavailable = true;
      for (const n of names) counts.set(n, null);
    }
  }

  // 2. Open issues + last reconciliation, grouped by rule (scoped), then
  //    attributed to tables through their detector sets (no N+1).
  const { sql: scopeSql, params: scopeParams } = await scopeClause(domain, auth);
  const openStatuses = `status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`;
  const ruleList = [...new Set(entries.flatMap((e) => e.detectors))];
  const ruleArray = ruleList.length ? `ARRAY[${ruleList.map((r) => `'${r}'`).join(",")}]` : "NULL";
  let openByRule = new Map<string, number>();
  let lastByRule = new Map<string, string | null>();
  let issuesUnavailable = false;
  if (ruleList.length) {
    try {
      const r = await query<{ rule: string; open: number; last: string | null }>(
        `SELECT rule, count(*)::int AS open, max(last_detected_at)::text AS last
           FROM public.integrity_issues
          WHERE ${openStatuses} AND rule = ANY(${ruleArray})${scopeSql}
          GROUP BY rule`,
        scopeParams,
      );
      for (const row of r.rows) {
        openByRule.set(row.rule, row.open);
        lastByRule.set(row.rule, row.last);
      }
    } catch {
      issuesUnavailable = true;
    }
  }

  const tables = entries.map((e) => {
    const liveCaptured = triggerCheckFailed ? null : liveTriggers.has(e.name);
    const triggerOk = liveCaptured === true;
    const open = e.detectors.reduce((s, r) => s + (openByRule.get(r) ?? 0), 0);
    const lastVals = e.detectors.map((r) => lastByRule.get(r) ?? null).filter(Boolean) as string[];
    const lastReconciled = lastVals.length
      ? lastVals.reduce((a, b) => (new Date(a).getTime() > new Date(b).getTime() ? a : b))
      : null;

    const gaps: string[] = [];
    if (e.detectors.length === 0) gaps.push("no detector");
    if (!triggerOk) gaps.push(triggerCheckFailed ? "trigger capture unverified" : "reconcile-only (no live trigger)");
    const coverage =
      e.detectors.length === 0
        ? "UNCOVERED"
        : triggerOk
          ? "COVERED"
          : triggerCheckFailed
            ? "UNVERIFIED"
            : "PARTIAL";

    return {
      table_name: `public.${e.name}`,
      row_count: counts.get(e.name) ?? (countsUnavailable ? null : 0),
      row_count_available: !countsUnavailable,
      primary_key: e.pk,
      kind: e.kind,
      relationship_columns: e.relationships.map((r) => `${r.from} → ${r.to}.${r.toCol} (${r.kind})`),
      relationships: e.relationships,
      detectors: e.detectors,
      trigger_captured: triggerOk,
      trigger_capture_verified: !triggerCheckFailed,
      capture_mode: triggerOk ? ("TRIGGER" as const) : ("RECONCILE_ONLY" as const),
      open_issue_count: issuesUnavailable ? null : open,
      open_issue_count_available: !issuesUnavailable,
      last_reconciled_at: lastReconciled,
      coverage_status: coverage,
      coverage_gaps: gaps,
      note: e.note ?? null,
      count_scope: "institution",
    };
  });

  return {
    domain: domain.id,
    countedAt: new Date().toISOString(),
    countScope: "institution",
    triggerCapturedLiveCheck: !triggerCheckFailed,
    issuesScopedToRole: scopeSql !== "" ? auth.role : "all",
    tables,
  };
}

// ── scan / reconcile (persist + route + verify-resolve; ledger writes only) ─
export async function domainScan(domain: DomainDefinition, auth: AuthContext) {
  const result = await reconcileIntegrity({
    actorId: auth.userId,
    actorRole: auth.role,
    source: "API",
  });
  return {
    domain: domain.id,
    scanId: new Date().toISOString(),
    ...result,
  };
}
