/**
 * Identity application services.
 *
 * Shared by the API layer and any future backend. Each service wraps
 * repository access + domain-event publication + audit. No UI, no HTTP.
 *
 * Every mutating service publishes a typed domain event (events.ts) so the
 * reactive store can update the directory, dashboard, etc.
 */

import { InMemoryIdentityRepos } from "./repositories";
import { PostgresProviderRepo, PostgresIdentityRepo, PostgresUserRepo, PostgresSessionRepo, PostgresRoleRepo, PostgresImportRepo, PostgresAuditRepo } from "./repositories-postgres";
import { query } from "@/lib/postgres";
import { publish, nextCorrelationId } from "./events";
import type { IdentityEvent, IdentitySession, AuditEvent } from "./types";
import type { CreateUserInput, UpdateUserInput, UserQuery } from "./schemas";

// In-memory repos are the deterministic test foundation (AUTH_MODE=mock).
// When AUTH_MODE=live OR DATABASE_URL is set (deployment with Postgres), the
// persistence-backed repos are used so SSO config, identity links, user
// records, sessions, roles, imports and audit survive restart.
// Explicit AUTH_MODE=mock is required to force the in-memory test path.
const isMock = process.env.AUTH_MODE === "mock";
const isLive = process.env.AUTH_MODE === "live" || (process.env.DATABASE_URL && !isMock);
const repos = new InMemoryIdentityRepos();
if (isLive) {
  repos.provider = new PostgresProviderRepo();
  repos.identity = new PostgresIdentityRepo();
  repos.user = new PostgresUserRepo();
  repos.session = new PostgresSessionRepo();
  repos.role = new PostgresRoleRepo();
  repos.import = new PostgresImportRepo();
  repos.audit = new PostgresAuditRepo();
}
export const AUTH_MODE_EFFECTIVE: "mock" | "live" = isLive ? "live" : "mock";

// ── Id generation ────────────────────────────────────────────────────

/**
 * Millisecond timestamps alone collide when two records are created in the same
 * tick (bulk provisioning, import commit, a double submit). A process-local
 * sequence makes every generated id unique within the running process.
 */
let idSequence = 0;
function makeId(prefix: string): string {
  idSequence += 1;
  return `${prefix}-${Date.now().toString(36)}-${idSequence.toString(36)}`;
}

// ── Event helper ─────────────────────────────────────────────────────

function emit(
  eventType: IdentityEvent["eventType"],
  actorId: string,
  targetId: string,
  payload: Record<string, unknown>
) {
  publish({
    eventId: makeId("evt"),
    eventType,
    timestamp: new Date().toISOString(),
    actorId,
    targetId,
    correlationId: nextCorrelationId(eventType),
    payload,
    source: "mock",
  });
}

function audit(type: AuditEvent["type"], actorId: string, targetId: string, detail: Record<string, unknown>) {
  repos.audit.append({
    id: makeId("aud"),
    type,
    actorId,
    targetId,
    detail,
    occurredAt: new Date().toISOString(),
  });
}

// ── User service ─────────────────────────────────────────────────────

export const userService = {
  async list(q: UserQuery) {
    const { items, total } = await repos.user.list(q);
    return { items, total, page: q.page, limit: q.limit, total_pages: Math.ceil(total / q.limit) };
  },

  async get(id: string) {
    const u = await repos.user.get(id);
    if (!u) return null;
    const [identities, sessions] = await Promise.all([
      repos.identity.listByUser(id),
      repos.session.listByUser(id),
    ]);
    return { user: u, identities, sessions };
  },

  async create(input: CreateUserInput, actorId = "system") {
    const user = {
      ...input,
      id: makeId(`usr-${input.user_type}`),
      department: input.department ?? null,
      designation: input.designation ?? null,
      academicYear: input.academicYear ?? null,
      phone: input.phone ?? null,
      externalReference: input.externalReference ?? null,
      status: input.status ?? ("provisioned" as const),
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await repos.user.create(user);
    audit("user_created", actorId, created.id, { source: "manual" });
    emit("identity.user.created", actorId, created.id, { institutionalId: created.institutionalId });
    return created;
  },

  async update(id: string, patch: UpdateUserInput, actorId = "system") {
    const u = await repos.user.update(id, patch);
    if (!u) return null;
    audit("user_updated", actorId, id, { fields: Object.keys(patch) });
    emit("identity.user.updated", actorId, id, { fields: Object.keys(patch) });
    return u;
  },

  async activate(id: string, actorId = "system") {
    const u = await repos.user.update(id, { status: "active" });
    if (!u) return null;
    audit("user_updated", actorId, id, { action: "activate" });
    emit("identity.user.activated", actorId, id, {});
    return u;
  },

  async deactivate(id: string, actorId = "system") {
    const u = await repos.user.update(id, { status: "inactive" });
    if (!u) return null;
    emit("identity.user.deactivated", actorId, id, {});
    return u;
  },

  async suspend(id: string, actorId = "system") {
    const u = await repos.user.update(id, { status: "suspended" });
    if (!u) return null;
    audit("account_suspended", actorId, id, {});
    emit("identity.user.suspended", actorId, id, {});
    return u;
  },

  async assignRole(id: string, roleId: string, actorId = "system") {
    const role = await repos.role.get(roleId);
    if (!role) return null;
    const u = await repos.user.update(id, { role: role.roleKey });
    if (!u) return null;
    audit("role_changed", actorId, id, { roleId, roleKey: role.roleKey });
    emit("identity.user.role.assigned", actorId, id, { roleId });
    return u;
  },

  async linkIdentity(id: string, input: { provider: "google" | "keycloak" | "oidc"; externalSubject: string; verifiedEmail: string }, actorId = "system") {
    const user = await repos.user.get(id);
    if (!user) return null;

    // The external identity's verified email must be the institutional address it
    // is being attached to. Without this check, any caller who can reach the link
    // endpoint could claim another account's Google subject.
    if (user.email.toLowerCase() !== input.verifiedEmail.toLowerCase()) {
      emit("identity.external_identity.link_rejected", actorId, id, {
        provider: input.provider,
        reason: "verified_email_mismatch",
      });
      throw new Error("VERIFIED_EMAIL_MISMATCH");
    }

    // A subject may be linked to at most one institutional account per provider.
    const already = await repos.identity.findBySubject(input.provider, input.externalSubject);
    if (already && already.userId !== id) {
      emit("identity.external_identity.link_rejected", actorId, id, {
        provider: input.provider,
        reason: "subject_already_linked",
      });
      throw new Error("IDENTITY_ALREADY_LINKED");
    }

    const identity = {
      id: makeId(`ext-${input.provider}`),
      userId: id,
      provider: input.provider,
      externalSubject: input.externalSubject,
      verifiedEmail: input.verifiedEmail,
      linkStatus: "linked" as const,
      linkedAt: new Date().toISOString(),
      unlinkedAt: null,
      lastAuthAt: null,
    };
    await repos.identity.link(identity);
    audit("identity_linked", actorId, id, { provider: input.provider });
    emit("identity.external_identity.linked", actorId, id, { provider: input.provider });
    return identity;
  },

  async unlinkIdentity(identityId: string, actorId = "system") {
    const i = await repos.identity.unlink(identityId);
    if (!i) return null;
    audit("identity_unlinked", actorId, i.userId, { provider: i.provider });
    emit("identity.external_identity.unlinked", actorId, i.userId, { identityId });
    return i;
  },
};

// ── Session service ──────────────────────────────────────────────────

export const sessionService = {
  async listAll() {
    return repos.session.listAll();
  },

  async listByUser(userId: string) {
    return repos.session.listByUser(userId);
  },

  async revoke(id: string, actorId = "system") {
    const s = await repos.session.revoke(id);
    if (s) {
      audit("session_revoked", actorId, s.userId, { sessionId: id });
      emit("identity.session.revoked", actorId, s.userId, { sessionId: id });
    }
    return s;
  },

  async revokeAll(userId: string, actorId = "system") {
    const n = await repos.session.revokeAllForUser(userId);
    emit("identity.session.revoked", actorId, userId, { all: true, count: n });
    return n;
  },
};

// ── Provider service ─────────────────────────────────────────────────

export const providerService = {
  list() {
    return repos.provider.list();
  },
  get(id: string) {
    return repos.provider.get(id);
  },
  async update(id: string, patch: Parameters<typeof repos.provider.update>[1], actorId = "system") {
    const p = await repos.provider.update(id, patch);
    if (p) {
      audit("provider_updated", actorId, id, { fields: Object.keys(patch) });
      emit("identity.provider.updated", actorId, id, {});
    }
    return p;
  },
  async validate(id: string) {
    const p = await repos.provider.get(id);
    if (!p) return { valid: false, reason: "provider not found" };
    // Real validation: check required fields against the provider kind.
    const issues: string[] = [];
    if (!p.clientId) issues.push("clientId missing");
    if (typeof p.clientId === "string" && p.clientId.includes("placeholder")) {
      issues.push("clientId is a placeholder — enter the real OAuth Client ID");
    }
    if (p.kind === "google" && !p.issuerUrl) issues.push("issuerUrl missing");
    if (p.kind === "keycloak" && !p.issuerUrl) issues.push("issuerUrl missing");
    if (p.kind === "google" && !p.redirectUri) issues.push("redirectUri missing");
    if (p.kind === "keycloak" && !p.redirectUri) issues.push("redirectUri missing");
    emit("identity.provider.validated", "system", id, { issues });
    return { valid: issues.length === 0, issues };
  },
};

// ── Dashboard service ────────────────────────────────────────────────

export const dashboardService = {
  async summary() {
    const { total, items: allUsers } = await repos.user.list({
      page: 1,
      limit: 10000,
      sort: "name",
      order: "asc",
    });
    const active = allUsers.filter((u) => u.status === "active").length;
    const inactive = allUsers.filter((u) => u.status === "inactive").length;
    const pending = allUsers.filter(
      (u) => u.status === "pending_approval" || u.status === "provisioned"
    ).length;

    const identities = await repos.identity.listAll();
    const linked = identities.filter((i) => i.linkStatus === "linked").length;
    const unlinked = identities.filter((i) => i.linkStatus === "unlinked").length;

    const audit = await repos.audit.list();
    const failedAuth = audit.filter((a) => a.type === "login_failure").length;

    return {
      totalUsers: total,
      activeUsers: active,
      inactiveUsers: inactive,
      pendingUsers: pending,
      linkedIdentities: linked,
      unlinkedAccounts: unlinked,
      failedAuthEvents: failedAuth,
    };
  },

  async activity() {
    return repos.audit.list().then((a) => a.slice(0, 20));
  },

  async security() {
    const audit = await repos.audit.list();
    const failures = audit.filter((a) => a.type === "login_failure");
    const suspensions = audit.filter((a) => a.type === "account_suspended");
    const revocations = audit.filter((a) => a.type === "session_revoked");
    return { loginFailures: failures.length, suspensions: suspensions.length, sessionRevocations: revocations.length };
  },
};

// ── Import service ───────────────────────────────────────────────────

export const importService = {
  list() {
    return repos.import.list();
  },
  get(id: string) {
    return repos.import.get(id);
  },

  /** Validate rows (dry-run). No mutation. */
  async validate(rows: Array<Record<string, unknown>>) {
    const errors: Array<{ row: number; field: string; reason: string }> = [];
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const valid = rows.filter((r) => str(r.institutionalId) && str(r.email) && str(r.fullName)).length;
    rows.forEach((r, i) => {
      if (!str(r.institutionalId)) errors.push({ row: i + 1, field: "institutionalId", reason: "missing" });
      if (!str(r.email) || !/^[^@]+@[^@]+$/.test(str(r.email))) errors.push({ row: i + 1, field: "email", reason: "invalid" });
      if (!str(r.fullName)) errors.push({ row: i + 1, field: "fullName", reason: "missing" });
    });
    return { total: rows.length, valid, invalid: errors.length, errors: errors.slice(0, 50) };
  },

  /** Commit an import batch. Inserts valid rows into public.users (live
   *  mode) or records a ledger-only stub (mock mode). Publishes
   *  import.started then completed/failed. */
  async commit(fileName: string, rows: Array<Record<string, unknown>>, actorId = "system") {
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const emailRe = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
    const isGood = (r: Record<string, unknown>) =>
      str(r.institutionalId) && emailRe.test(str(r.email)) && str(r.fullName);
    const valid = rows.filter(isGood);
    const batch = {
      id: makeId("imp"),
      fileName,
      totalRows: rows.length,
      created: 0,
      updated: 0,
      unchanged: 0,
      rejected: rows.length - valid.length,
      duplicates: 0,
      requiresReview: 0,
      status: rows.length - valid.length === 0 ? ("completed" as const) : ("partial" as const),
      executedAt: new Date().toISOString(),
      errors: [] as Array<{ row: number; field: string; reason: string }>,
    };
    emit("identity.import.started", actorId, batch.id, { fileName, rows: rows.length });

    // Live mode: actually insert the valid rows into public.users.
    // unique_id (institutional ID) is the natural key; email is the
    // authentication subject; role defaults to 'student'; status 'ACTIVE'.
    if (AUTH_MODE_EFFECTIVE === "live" && valid.length > 0) {
      const ids = valid.map((r) => str(r.institutionalId));
      const { rows: existing } = await query<{ unique_id: string }>(
        `SELECT unique_id FROM public.users WHERE unique_id = ANY($1::text[])`,
        [ids],
      );
      const existingIds = new Set(existing.map((r) => r.unique_id));
      const dupCount = existingIds.size;
      batch.duplicates = dupCount;
      batch.updated = dupCount;

      const insertRows = valid.filter((r) => !existingIds.has(str(r.institutionalId)));
      if (insertRows.length > 0) {
        // Two-pass insert: first on unique_id, then catch email conflicts.
        // (Postgres only allows one ON CONFLICT clause per statement, so
        // we handle the two unique constraints separately.)
        const ins = await query(
          `WITH staged AS (
             SELECT
               gen_random_uuid() AS id,
               v.unique_id,
               v.email,
               v.full_name
             FROM unnest($1::text[], $2::text[], $3::text[]) AS v(unique_id, email, full_name)
           )
           INSERT INTO public.users (id, unique_id, email, name, role, status, first_onboard_message_sent)
           SELECT s.id, s.unique_id, s.email, s.full_name, 'student', 'ACTIVE', NULL
           FROM staged s
           WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.unique_id = s.unique_id)
              AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u.email = s.email)
           RETURNING id`,
          [
            insertRows.map((r) => str(r.institutionalId)),
            insertRows.map((r) => str(r.email)),
            insertRows.map((r) => str(r.fullName)),
          ],
        );
        batch.created = ins.rows.length;
      }
    } else if (AUTH_MODE_EFFECTIVE !== "live") {
      // Mock mode: ledger only (no user insert).
      batch.created = valid.length;
    }

    await repos.import.upsert(batch);
    audit("import_executed", actorId, batch.id, { rows: rows.length });
    emit(batch.status === "completed" ? "identity.import.completed" : "identity.import.failed", actorId, batch.id, { created: batch.created });
    return batch;
  },
};

// ── Auth service ────────────────────────────────────────────────────

export const authService = {
  config() {
    const providers = AUTH_MODE_EFFECTIVE === "live"
      ? (repos.provider instanceof PostgresProviderRepo ? ["keycloak", "google"] : ["keycloak"])
      : ["google"];
    return {
      auth_mode: AUTH_MODE_EFFECTIVE,
      providerAvailability: providers,
      loginMethods: AUTH_MODE_EFFECTIVE === "live" ? ["password", "sso"] : ["mock"],
      configuredRedirectUris: ["/identity/sso/callback/google", "/api/v1/identity/auth/oidc/callback"],
      mockOrLive: AUTH_MODE_EFFECTIVE,
    };
  },

  /** Mock login — returns a simulated session for a provisioned account. */
  async mockLogin(email: string) {
    const { items } = await repos.user.list({ page: 1, limit: 10000, q: email, sort: "name", order: "asc" });
    const user = items.find((u) => u.email === email);
    if (!user) {
      emit("identity.authentication.failed", "system", "unknown", { reason: "not_found" });
      throw new Error("USER_NOT_FOUND");
    }
    if (user.status !== "active") {
      emit("identity.authentication.failed", "system", user.id, { reason: `status_${user.status}` });
      throw new Error("ACCOUNT_INACTIVE");
    }
    audit("login_success", "system", user.id, { method: "mock" });
    emit("identity.authentication.succeeded", "system", user.id, {});
    return { userId: user.id, role: user.role, mockSession: `mock-session-${user.id}` };
  },
};

export { repos };
