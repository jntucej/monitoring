// src/lib/agent/scope-resolver.ts
// Phase E follow-up: TRUSTED RESOURCE-SCOPE RESOLVER.
//
// This module is the ONLY source of resource-scope truth for the agent. It
// resolves institution, department, assigned classes, and assigned subjects
// from AUTHORITATIVE server-side data (public.users, faculty_assignments,
// classes, user_departments) — never from the model, the request body, or a
// previously generated manifest.
//
// Hard rules (Phase E follow-up §1-§2):
//   - Scope, department IDs, assignment IDs, and user IDs supplied by the
//     model are NEVER authorization facts. The model may propose a resource
//     (e.g. a class it wants attendance for); the server validates that
//     proposal against the resolved scope here.
//   - Role permissions (canInvokeAgentTool) and assignment-derived scope
//     (this module) are SEPARATE. A tool being granted to a role does NOT
//     mean the user may use it on any resource.
//   - Fail closed: any resolver failure produces a denial, never a partial
//     or default-allow scope.
//
// The resolver takes an injected ScopeReader so it is testable offline and the
// production wiring can supply the real Postgres-backed reader.

import { query } from "@/lib/postgres";

/** The resolved resource scope for ONE authenticated user + active role. */
export interface ResourceScope {
  /** The institution the user belongs to, or null when unresolved. */
  institutionId: string | null;
  /** Departments the user is a member of / chairs (authoritative). */
  departmentIds: string[];
  /** Classes the user is assigned to teach/mentor (authoritative). */
  classIds: string[];
  /** Subjects the user is assigned to (authoritative). */
  subjectIds: string[];
}

/** A specific resource the model (or user) wants to act on. UNTRUSTED. */
export interface ScopeClaim {
  kind: "class" | "department" | "subject" | "institution";
  id: string;
  /** Optional institution the claim asserts; must match the resolved scope. */
  institutionId?: string | null;
}

export interface ScopeDecision {
  allowed: boolean;
  reason?: "OUT_OF_SCOPE" | "INSTITUTION_MISMATCH" | "EMPTY_SCOPE" | "UNKNOWN_KIND";
}

/**
 * Authoritative data access. Injected so the resolver is offline-testable;
 * production wires the Postgres implementation below.
 */
export interface ScopeReader {
  institutionOf(userId: string): Promise<string | null>;
  departmentsOf(userId: string): Promise<string[]>;
  assignedClassesOf(userId: string): Promise<string[]>;
  assignedSubjectsOf(userId: string): Promise<string[]>;
}

/**
 * Resolve the trusted scope for a user. FAILS CLOSED: if any authoritative
 * lookup throws, this rejects — the caller must treat a rejection as a denial,
 * never as an empty-but-usable scope.
 */
export async function resolveResourceScope(
  auth: { userId: string; role: string },
  reader: ScopeReader,
): Promise<ResourceScope> {
  const [institutionId, departmentIds, classIds, subjectIds] = await Promise.all([
    reader.institutionOf(auth.userId),
    reader.departmentsOf(auth.userId),
    reader.assignedClassesOf(auth.userId),
    reader.assignedSubjectsOf(auth.userId),
  ]);
  return { institutionId, departmentIds, classIds, subjectIds };
}

/**
 * Execution-time enforcement: decide whether a SPECIFIC claim is within the
 * resolved scope. Takes ONLY the server-resolved scope + the claim — there is
 * no role or userId parameter, so a caller cannot widen scope by passing one.
 *
 * Fail-closed rules:
 *   - Empty scope (nothing resolved) -> deny everything.
 *   - Claim institution (if present) must match the resolved institution.
 *   - The claimed resource must be in the corresponding resolved set.
 */
export function assertScopeAllows(scope: ResourceScope, claim: ScopeClaim): ScopeDecision {
  // Fail closed on an unresolved scope.
  if (
    !scope.institutionId &&
    scope.departmentIds.length === 0 &&
    scope.classIds.length === 0 &&
    scope.subjectIds.length === 0
  ) {
    return { allowed: false, reason: "EMPTY_SCOPE" };
  }

  // Institution mismatch: a claim asserting a different institution is denied.
  if (claim.institutionId && scope.institutionId && claim.institutionId !== scope.institutionId) {
    return { allowed: false, reason: "INSTITUTION_MISMATCH" };
  }

  switch (claim.kind) {
    case "class":
      return scope.classIds.includes(claim.id)
        ? { allowed: true }
        : { allowed: false, reason: "OUT_OF_SCOPE" };
    case "department":
      return scope.departmentIds.includes(claim.id)
        ? { allowed: true }
        : { allowed: false, reason: "OUT_OF_SCOPE" };
    case "subject":
      return scope.subjectIds.includes(claim.id)
        ? { allowed: true }
        : { allowed: false, reason: "OUT_OF_SCOPE" };
    case "institution":
      return scope.institutionId === claim.id
        ? { allowed: true }
        : { allowed: false, reason: "OUT_OF_SCOPE" };
    default:
      return { allowed: false, reason: "UNKNOWN_KIND" };
  }
}

/**
 * Extract resource-scope claims from a tool call's arguments. The arguments are
 * UNTRUSTED (model- or user-supplied); each claim is validated against the
 * server-resolved scope before execution. Unknown argument keys are ignored —
 * only recognized resource references become claims.
 *
 * Shared by the gateway (executeAgentTool) and the agent-service so there is
 * ONE claim-extraction source of truth (verifier HIGH-1 coverage).
 *
 * Coverage: class, department (both `departmentId`/`department_id` AND the
 * singular `department` key the HOD tools read), subject, and institution.
 * Keys with no scope dimension (target_ref, requestId, …) are not claims and
 * are handled by the tool's own internal scoping.
 */
// ── M3: per-argument scope-claim mapping (explicit, reviewed) ────────────────
// The resource-bearing argument keys a tool may read, mapped to the scope
// dimension they authorize against. A key in this table becomes a scope claim
// validated by assertScopeAllows. Keys that carry a resource but are NOT here
// (target_ref, requestId, studentId, circular_id, ticket_id, …) are deliberate
// NON-CLAIMS: the owning tool re-validates them internally against its
// authoritative context (the tool-level backstop). This makes "which keys are
// claims vs. which are tool-internal" explicit instead of an ad-hoc list.
export const ARGUMENT_SCOPE_CLAIM_KEYS: Record<string, ScopeClaim["kind"]> = {
  // class
  classId: "class",
  class_id: "class",
  // department (camel/snake IDs + the singular `department` key HOD tools read)
  departmentId: "department",
  department_id: "department",
  department: "department",
  // subject (snake_case + the camelCase `subjectCode` the marks tool reads)
  subjectId: "subject",
  subject_id: "subject",
  subject_code: "subject",
  subjectCode: "subject",
  // institution
  institutionId: "institution",
  institution_id: "institution",
};

/**
 * Extract resource-scope claims from a tool call's arguments. The arguments
 * are UNTRUSTED; each claim is validated against the server-resolved scope
 * before execution. Shared by the gateway and the agent-service (one source
 * of truth). Only ARGUMENT_SCOPE_CLAIM_KEYS become claims.
 */
export function claimsFromArgs(args: Record<string, unknown>): ScopeClaim[] {
  const claims: ScopeClaim[] = [];
  for (const [key, kind] of Object.entries(ARGUMENT_SCOPE_CLAIM_KEYS)) {
    const value = args[key];
    if (typeof value === "string" && value) claims.push({ kind, id: value });
  }
  return claims;
}

// ── Production reader (Postgres-backed, authoritative tables) ────────────────
// Mirrors the data sources the existing faculty/HOD context resolvers use:
//   - institution: public.users.location_id (institution/college anchor)
//   - departments: public.users.department_id + public.user_departments
//   - classes/subjects: public.faculty_assignments JOIN public.classes
// These queries are READ-ONLY and reuse the same tables the rest of the agent
// stack already trusts.

export const postgresScopeReader: ScopeReader = {
  async institutionOf(userId) {
    const { rows } = await query<{ location_id: string | null }>(
      `SELECT location_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
      [userId],
    );
    return rows[0]?.location_id ?? null;
  },

  async departmentsOf(userId) {
    // Direct department on the user record + any explicitly chaired/linked
    // departments (user_departments), deduplicated. FAIL CLOSED: if the
    // user_departments lookup errors, the whole resolution rejects rather than
    // silently shrinking scope (a transient/perms error must not produce false
    // denials for chaired departments, and must not silently widen access).
    const [directRes, linkedRes] = await Promise.all([
      query<{ department_id: string | null }>(
        `SELECT department_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
        [userId],
      ),
      query<{ department_id: string }>(
        `SELECT department_id FROM public.user_departments WHERE user_id = $1::uuid`,
        [userId],
      ),
    ]);
    const direct = directRes.rows[0]?.department_id ? [directRes.rows[0].department_id] : [];
    const linked = linkedRes.rows.map((r) => r.department_id);
    return [...new Set([...direct, ...linked])];
  },

  async assignedClassesOf(userId) {
    // is_active = TRUE is REQUIRED: a revoked/inactive assignment must not
    // yield an allowed scope claim (matches context-resolver.ts:84 and the
    // attendance tool's SQL). Without this, a revoked assignment still grants
    // access — contradicting the revocation guarantee.
    const { rows } = await query<{ class_id: string }>(
      `SELECT DISTINCT fa.class_id::text AS class_id
         FROM public.faculty_assignments fa
         JOIN public.classes c ON c.id = fa.class_id
        WHERE fa.faculty_id = $1::uuid AND fa.is_active = TRUE`,
      [userId],
    );
    return rows.map((r) => r.class_id);
  },

  async assignedSubjectsOf(userId) {
    // is_active = TRUE for consistency with assignedClassesOf (verifier
    // round-2 observation): a revoked assignment must not yield a subject
    // claim either.
    const { rows } = await query<{ subject_code: string }>(
      `SELECT DISTINCT subject_code
         FROM public.faculty_assignments
        WHERE faculty_id = $1::uuid AND subject_code IS NOT NULL AND is_active = TRUE`,
      [userId],
    );
    return rows.map((r) => r.subject_code);
  },
};