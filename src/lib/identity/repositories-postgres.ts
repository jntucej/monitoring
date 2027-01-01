/**
 * Postgres-backed repositories for the SSO identity layer (AUTH_MODE=live).
 *
 * These map the `sso_providers`, `external_identities` and `sso_nonce_store`
 * tables (migration 20271230000007) onto the same repo interfaces the
 * in-memory implementation uses, so services do not change. The in-memory
 * repos remain the deterministic test foundation; this layer is the
 * deployment-ready persistence.
 *
 * Secrets: `sso_providers.config` jsonb holds server-side-only values
 * (client secret, token lifetime). The read path returns only the public
 * columns; the secret-bearing config is never serialized into a UI
 * response.
 */

import { query, withTransaction } from "@/lib/postgres";
import type {
  ExternalIdentity,
  IdentityProvider,
  ProviderKind,
  ProviderStatus,
} from "./types";
import type { IdentityRepo, ProviderRepo } from "./repositories";

// ── Row mappers (DB row ⇄ domain type) ───────────────────────────────

type ProviderRow = {
  id: string;
  kind: ProviderKind;
  name: string | null;
  client_id: string | null;
  issuer_url: string | null;
  redirect_uri: string | null;
  scopes: string[] | null;
  pkce_method: "S256" | "plain";
  enabled: boolean;
};

function providerStatus(p: Pick<IdentityProvider, "enabled" | "clientId">): ProviderStatus {
  // "configured" only when a real client id is present AND enabled; otherwise
  // "simulated" so the UI never shows a mock record as live.
  return p.enabled && p.clientId ? "configured" : "simulated";
}

function toProvider(r: ProviderRow): IdentityProvider {
  return {
    id: r.id,
    kind: r.kind,
    name: r.name ?? r.kind,
    status: providerStatus({ enabled: r.enabled, clientId: r.client_id ?? "" }),
    clientId: r.client_id ?? "",
    issuerUrl: r.issuer_url,
    redirectUri: r.redirect_uri,
    scopes: r.scopes ?? [],
    pkceMethod: r.pkce_method,
    enabled: r.enabled,
    lastSyncAt: null,
  };
}

const PROVIDER_COLS = `id, kind, name, client_id, issuer_url, redirect_uri, scopes, pkce_method, enabled`;

type ExtIdRow = {
  id: string;
  user_id: string;
  provider: "google" | "keycloak" | "oidc";
  provider_subject: string;
  provider_email: string | null;
  email_verified: boolean;
  status: "linked" | "unlinked" | "conflict" | "pending_approval";
  linked_at: string | null;
  unlinked_at: string | null;
  last_auth_at: string | null;
};

function toExtIdentity(r: ExtIdRow): ExternalIdentity {
  return {
    id: r.id,
    userId: r.user_id,
    provider: r.provider,
    externalSubject: r.provider_subject,
    verifiedEmail: r.provider_email ?? "",
    linkStatus: r.status === "pending_approval" ? "unlinked" : r.status === "linked" ? "linked" : "conflict",
    linkedAt: r.linked_at,
    unlinkedAt: r.unlinked_at,
    lastAuthAt: r.last_auth_at,
  };
}

// ── ProviderRepo (Postgres) ────────────────────────────────────────────

export class PostgresProviderRepo implements ProviderRepo {
  async list(): Promise<IdentityProvider[]> {
    const res = await query<ProviderRow>(`SELECT ${PROVIDER_COLS} FROM sso_providers ORDER BY kind`);
    return res.rows.map(toProvider);
  }

  async get(id: string): Promise<IdentityProvider | null> {
    const res = await query<ProviderRow>(`SELECT ${PROVIDER_COLS} FROM sso_providers WHERE id = $1`, [id]);
    return res.rows[0] ? toProvider(res.rows[0]) : null;
  }

  async update(id: string, patch: Partial<IdentityProvider>): Promise<IdentityProvider | null> {
    const res = await query<ProviderRow>(
      `UPDATE sso_providers SET
         client_id    = COALESCE($2, client_id),
         issuer_url   = COALESCE($3, issuer_url),
         redirect_uri = COALESCE($4, redirect_uri),
         scopes       = COALESCE($5, scopes),
         pkce_method  = COALESCE($6, pkce_method),
         enabled      = COALESCE($7, enabled),
         updated_at   = now()
       WHERE id = $1
       RETURNING ${PROVIDER_COLS}`,
      [
        id,
        patch.clientId ?? null,
        patch.issuerUrl ?? null,
        patch.redirectUri ?? null,
        patch.scopes ?? null,
        patch.pkceMethod ?? null,
        patch.enabled ?? null,
      ],
    );
    return res.rows[0] ? toProvider(res.rows[0]) : null;
  }

  /** Upsert a provider by kind (used when the wizard saves the first config). */
  async upsertByKind(kind: ProviderKind, fields: Partial<IdentityProvider>): Promise<IdentityProvider> {
    const res = await query<ProviderRow>(
      `INSERT INTO sso_providers (kind, client_id, issuer_url, redirect_uri, scopes, pkce_method, enabled)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (kind) DO UPDATE SET
         client_id    = COALESCE(EXCLUDED.client_id, sso_providers.client_id),
         issuer_url   = COALESCE(EXCLUDED.issuer_url, sso_providers.issuer_url),
         redirect_uri = COALESCE(EXCLUDED.redirect_uri, sso_providers.redirect_uri),
         scopes       = COALESCE(EXCLUDED.scopes, sso_providers.scopes),
         pkce_method  = COALESCE(EXCLUDED.pkce_method, sso_providers.pkce_method),
         enabled      = COALESCE(EXCLUDED.enabled, sso_providers.enabled),
         updated_at   = now()
       RETURNING ${PROVIDER_COLS}`,
      [
        kind,
        fields.clientId ?? null,
        fields.issuerUrl ?? null,
        fields.redirectUri ?? null,
        fields.scopes ?? null,
        fields.pkceMethod ?? "S256",
        fields.enabled ?? false,
      ],
    );
    return toProvider(res.rows[0]);
  }
}

// ── IdentityRepo (Postgres) ────────────────────────────────────────────

// The live schema has: id, user_id, provider, provider_subject, provider_email,
// email_verified, status, linked_at, linked_by, created_at, updated_at.
// unlinked_at / last_auth_at are not present on this host; select NULL so the
// code stays schema-tolerant instead of 500-ing on the missing columns.
const EXTID_COLS = `id, user_id, provider, provider_subject, provider_email, email_verified, status, linked_at, NULL::timestamptz AS unlinked_at, NULL::timestamptz AS last_auth_at`;

export class PostgresIdentityRepo implements IdentityRepo {
  async listAll(): Promise<ExternalIdentity[]> {
    const res = await query<ExtIdRow>(`SELECT ${EXTID_COLS} FROM external_identities`);
    return res.rows.map(toExtIdentity);
  }

  async listByUser(userId: string): Promise<ExternalIdentity[]> {
    const res = await query<ExtIdRow>(`SELECT ${EXTID_COLS} FROM external_identities WHERE user_id = $1`, [userId]);
    return res.rows.map(toExtIdentity);
  }

  /**
   * Find a non-unlinked link for an upstream subject. Used for the
   * "already linked" + "duplicate Google subject" checks.
   */
  async findBySubject(provider: string, externalSubject: string): Promise<ExternalIdentity | null> {
    const res = await query<ExtIdRow>(
      `SELECT ${EXTID_COLS} FROM external_identities
       WHERE provider = $1 AND provider_subject = $2 AND status <> 'unlinked' LIMIT 1`,
      [provider, externalSubject],
    );
    return res.rows[0] ? toExtIdentity(res.rows[0]) : null;
  }

  /**
   * Create a link. Enforces UNIQUE(provider, provider_subject) and
   * UNIQUE(user_id, provider, provider_subject); a conflict throws a
   * 23505 (unique_violation) that the caller maps to a 409 conflict.
   */
  async link(id: ExternalIdentity): Promise<ExternalIdentity> {
    const res = await query<ExtIdRow>(
      `INSERT INTO external_identities
         (id, user_id, provider, provider_subject, provider_email, email_verified, status, linked_at, linked_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, now(), $8)
       RETURNING ${EXTID_COLS}`,
      [
        id.id,
        id.userId,
        id.provider,
        id.externalSubject,
        id.verifiedEmail || null,
        id.linkStatus === "linked",
        id.linkStatus === "linked" ? "linked" : "pending_approval",
        null,
      ],
    );
    return toExtIdentity(res.rows[0]);
  }

  /** Mark unlinked (soft); keep the row for audit + conflict history. */
  async unlink(id: string): Promise<ExternalIdentity | null> {
    const res = await query<ExtIdRow>(
      `UPDATE external_identities SET status = 'unlinked', updated_at = now()
       WHERE id = $1 RETURNING ${EXTID_COLS}`,
      [id],
    );
    return res.rows[0] ? toExtIdentity(res.rows[0]) : null;
  }

  /** Admin resolution of a conflict: mark a chosen link linked + record the actor. */
  async resolveConflict(id: string, linkedBy: string): Promise<ExternalIdentity | null> {
    const res = await query<ExtIdRow>(
      `UPDATE external_identities SET status = 'linked', linked_by = $2, updated_at = now()
       WHERE id = $1 RETURNING ${EXTID_COLS}`,
      [id, linkedBy],
    );
    return res.rows[0] ? toExtIdentity(res.rows[0]) : null;
  }
}

// ── Nonce store (PKCE state) ──────────────────────────────────────────

export interface SsoNonce {
  state: string;
  codeVerifier: string;
  /**
   * OIDC nonce persisted alongside the PKCE verifier. Stored in the
   * existing `user_email_hint` column (unused by any caller) to avoid a
   * schema migration; the callback asserts the ID token echoes it.
   */
  userEmailHint: string | null;
  /**
   * Which IdP initiated the flow ('keycloak' | 'google'). The callback reads
   * this to route the code-verifier lookup to the correct exchange path,
   * so a direct-Google initiate never hits a Keycloak-enabled callback.
   */
  provider: "keycloak" | "google";
  expiresAt: string;
}

export async function storeSsoNonce(n: SsoNonce): Promise<void> {
  await query(
    `INSERT INTO sso_nonce_store (id, code_verifier, user_email_hint, expires_at, provider)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET code_verifier = EXCLUDED.code_verifier,
       user_email_hint = EXCLUDED.user_email_hint, expires_at = EXCLUDED.expires_at,
       provider = EXCLUDED.provider`,
    [n.state, n.codeVerifier, n.userEmailHint ?? null, n.expiresAt, n.provider],
  );
}

export async function consumeSsoNonce(state: string): Promise<SsoNonce | null> {
  type NonceRow = { state: string; codeVerifier: string; userEmailHint: string | null; provider: "keycloak" | "google"; expiresAt: string };
  const res = await query<NonceRow>(
    `SELECT id AS state, code_verifier AS "codeVerifier", user_email_hint AS "userEmailHint",
            provider, expires_at AS "expiresAt"
     FROM sso_nonce_store WHERE id = $1 AND expires_at > now() FOR UPDATE`,
    [state],
  );
  // Delete after reading so the state is single-use (prevents replay).
  await query(`DELETE FROM sso_nonce_store WHERE id = $1`, [state]);
  return res.rows[0] ?? null;
}

// Re-export the transaction helper for atomic first-link (link + audit +
// onboarding step) — a crash between two separate writes would otherwise
// break the closed-loop guarantee.
export { withTransaction };

// ── Live-mode repos: users / sessions / roles / imports / audit ──────────
// Previously these five repos stayed in-memory even in AUTH_MODE=live, so
// IAM user provisioning, role grants, session revocations, import commits
// and the audit trail vanished on restart. They now persist onto real
// tables: users, sessions, config_roles, user_roles (+ new ledger tables
// from migration 20271230000010). Status mapping is explicit — the IAM
// AccountStatus vocabulary never leaks into users.status CHECK.

import type {
  AccountStatus, AuditEvent, IdentitySession, ImportBatch, InstitutionalUser,
  Permission, Role,
} from "./types";
import type { AuditRepo, ImportRepo, RoleRepo, SessionRepo, UserRepo } from "./repositories";
import type { UserQuery } from "./schemas";

const IAM_TO_DB_STATUS: Record<AccountStatus, string> = {
  active: "ACTIVE", inactive: "DISABLED", suspended: "SUSPENDED",
  pending_approval: "LOCKED", provisioned: "LOCKED", deactivated: "DEPROVISIONED",
};
const DB_TO_IAM_STATUS: Record<string, AccountStatus> = {
  ACTIVE: "active", DISABLED: "inactive", SUSPENDED: "suspended",
  LOCKED: "pending_approval", DEPROVISIONED: "deactivated",
};
function userTypeFor(role: string): InstitutionalUser["user_type"] {
  if (role === "student") return "student";
  if (role === "faculty") return "faculty";
  if (["admin", "sysadmin", "principal", "vice_principal", "hod"].includes(role)) return "admin";
  if (["staff", "guardian", "parent", "guard", "operator", "super"] .includes(role)) return "staff";
  return "other";
}

type UserRow = {
  id: string; unique_id: string; email: string; name: string; role: string;
  department_id: string | null; phone: string | null; status: string;
  created_at: string; updated_at: string;
};
const USER_COLS = `id, unique_id, email, name, role, department_id, phone, status, created_at, updated_at`;
function toUser(r: UserRow): InstitutionalUser {
  return {
    id: r.id, institutionalId: r.unique_id, email: r.email, fullName: r.name,
    role: r.role, department: r.department_id, designation: null,
    user_type: userTypeFor(r.role),
    status: DB_TO_IAM_STATUS[r.status] ?? "inactive",
    academicYear: null, phone: r.phone, externalReference: null,
    lastLoginAt: null,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export class PostgresUserRepo implements UserRepo {
  async list(q: UserQuery) {
    const where: string[] = ["deleted_at IS NULL"];
    const args: unknown[] = [];
    if (q.role) { args.push(q.role); where.push(`role = $${args.length}`); }
    if (q.department) { args.push(q.department); where.push(`department_id = $${args.length}`); }
    if (q.status) { args.push(IAM_TO_DB_STATUS[q.status]); where.push(`status = $${args.length}`); }
    if (q.q) { args.push(`%${q.q}%`); where.push(`(name ILIKE $${args.length} OR email ILIKE $${args.length} OR unique_id ILIKE $${args.length})`); }
    const orderCol = q.sort === "created_at" ? "created_at" : q.sort === "last_login" ? "created_at" : "name";
    const dir = q.order === "desc" ? "DESC" : "ASC";
    const { rows: cnt } = await query<{ n: number }>(
      `SELECT COUNT(*)::int AS n FROM public.users WHERE ${where.join(" AND ")}`, args);
    args.push(q.limit, (q.page - 1) * q.limit);
    const { rows } = await query<UserRow>(
      `SELECT ${USER_COLS} FROM public.users WHERE ${where.join(" AND ")}
        ORDER BY ${orderCol} ${dir} LIMIT $${args.length - 1} OFFSET $${args.length}`, args);
    return { items: rows.map(toUser), total: cnt[0]?.n ?? 0 };
  }
  async get(id: string) {
    const { rows } = await query<UserRow>(
      `SELECT ${USER_COLS} FROM public.users WHERE id = $1 AND deleted_at IS NULL`, [id]);
    return rows[0] ? toUser(rows[0]) : null;
  }
  async create(user: InstitutionalUser) {
    const { rows } = await query<UserRow>(
      `INSERT INTO public.users (id, unique_id, name, role, email, phone, department_id, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${USER_COLS}`,
      [user.id, user.institutionalId, user.fullName, user.role, user.email,
       user.phone, user.department, IAM_TO_DB_STATUS[user.status] ?? "ACTIVE"]);
    return toUser(rows[0]);
  }
  async update(id: string, patch: Partial<InstitutionalUser>) {
    const sets: string[] = []; const args: unknown[] = [id];
    const put = (col: string, val: unknown) => { args.push(val); sets.push(`${col} = $${args.length}`); };
    if (patch.fullName !== undefined) put("name", patch.fullName);
    if (patch.email !== undefined) put("email", patch.email);
    if (patch.role !== undefined) put("role", patch.role);
    if (patch.phone !== undefined) put("phone", patch.phone);
    if (patch.department !== undefined) put("department_id", patch.department);
    if (patch.status !== undefined) put("status", IAM_TO_DB_STATUS[patch.status]);
    if (!sets.length) return this.get(id);
    sets.push(`updated_at = NOW()`);
    const { rows } = await query<UserRow>(
      `UPDATE public.users SET ${sets.join(", ")} WHERE id = $1 AND deleted_at IS NULL RETURNING ${USER_COLS}`, args);
    return rows[0] ? toUser(rows[0]) : null;
  }
}

type SessionRow = {
  id: string; user_id: string; refresh_hash: string; expires_at: string;
  created_at: string; last_seen_at: string | null; revoked_at: string | null;
};
function toSession(r: SessionRow): IdentitySession {
  const status: IdentitySession["status"] = r.revoked_at ? "revoked"
    : new Date(r.expires_at).getTime() < Date.now() ? "expired" : "active";
  return {
    id: r.id, userId: r.user_id,
    sessionIdMasked: `…${r.refresh_hash.slice(-6)}`,
    device: "unknown", browser: "unknown",
    lastActivityAt: r.last_seen_at ? new Date(r.last_seen_at).toISOString() : new Date(r.created_at).toISOString(),
    createdAt: new Date(r.created_at).toISOString(),
    expiresAt: new Date(r.expires_at).toISOString(),
    status,
  };
}
const SESSION_COLS = `id, user_id, refresh_hash, expires_at, created_at, last_seen_at, revoked_at`;
export class PostgresSessionRepo implements SessionRepo {
  async listAll() {
    const { rows } = await query<SessionRow>(
      `SELECT ${SESSION_COLS} FROM public.sessions ORDER BY created_at DESC LIMIT 500`);
    return rows.map(toSession);
  }
  async listByUser(userId: string) {
    const { rows } = await query<SessionRow>(
      `SELECT ${SESSION_COLS} FROM public.sessions WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`, [userId]);
    return rows.map(toSession);
  }
  async revoke(id: string) {
    const { rows } = await query<SessionRow>(
      `UPDATE public.sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL RETURNING ${SESSION_COLS}`, [id]);
    if (rows[0]) return toSession(rows[0]);
    const { rows: cur } = await query<SessionRow>(
      `SELECT ${SESSION_COLS} FROM public.sessions WHERE id = $1`, [id]);
    return cur[0] ? toSession(cur[0]) : null;
  }
  async revokeAllForUser(userId: string) {
    const { rows } = await query<{ n: number }>(
      `UPDATE public.sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL RETURNING 1 AS n`, [userId]);
    return rows.length;
  }
}

// Permission catalogue mirrors the IAM permission keys; grants persist in
// identity_role_permissions keyed by institutional role.
export const IAM_PERMISSION_KEYS = [
  "view_users", "provision_users", "deactivate_users", "view_sessions",
  "revoke_sessions", "view_providers", "manage_providers", "link_identities",
  "view_audit", "export_audit", "manage_roles", "run_imports",
] as const;
function permissionFor(key: string): Permission {
  return { id: `perm-${key}`, key, label: key.replace(/_/g, " "), category: "iam" };
}

export class PostgresRoleRepo implements RoleRepo {
  async list() {
    const { rows } = await query<{ code: string; display_name: string; is_active: boolean }>(
      `SELECT code, display_name, is_active FROM public.config_roles ORDER BY code`);
    const out: Role[] = [];
    for (const r of rows) {
      const { rows: pc } = await query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM public.identity_role_permissions WHERE role_key = $1`, [r.code]);
      const { rows: uc } = await query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM public.users WHERE role = $1 AND deleted_at IS NULL`, [r.code]);
      out.push({
        id: `role-${r.code}`, name: r.display_name, roleKey: r.code,
        description: r.display_name, permissionCount: pc[0]?.n ?? 0,
        assignedUserCount: uc[0]?.n ?? 0, active: r.is_active ?? true,
      });
    }
    return out;
  }
  async get(id: string) {
    const code = id.startsWith("role-") ? id.slice(5) : id;
    const all = await this.list();
    return all.find((r) => r.roleKey === code) ?? null;
  }
  async create(role: Role) {
    await query(
      `INSERT INTO public.config_roles (code, display_name, is_active) VALUES ($1,$2,$3)
       ON CONFLICT (code) DO UPDATE SET display_name = EXCLUDED.display_name, is_active = EXCLUDED.is_active, updated_at = NOW()`,
      [role.roleKey, role.name, role.active]);
    const got = await this.get(role.roleKey);
    return got ?? role;
  }
  async update(id: string, patch: Partial<Role>) {
    const code = id.startsWith("role-") ? id.slice(5) : id;
    const sets: string[] = []; const args: unknown[] = [code];
    if (patch.name !== undefined) { args.push(patch.name); sets.push(`display_name = $${args.length}`); }
    if (patch.active !== undefined) { args.push(patch.active); sets.push(`is_active = $${args.length}`); }
    if (sets.length) {
      sets.push(`updated_at = NOW()`);
      await query(`UPDATE public.config_roles SET ${sets.join(", ")} WHERE code = $1`, args);
    }
    return this.get(code);
  }
  async permissions() { return IAM_PERMISSION_KEYS.map(permissionFor); }
  async permissionsFor(roleId: string) {
    const code = roleId.startsWith("role-") ? roleId.slice(5) : roleId;
    const { rows } = await query<{ permission_key: string }>(
      `SELECT permission_key FROM public.identity_role_permissions WHERE role_key = $1 ORDER BY permission_key`, [code]);
    return rows.map((r) => permissionFor(r.permission_key));
  }
  async setPermissions(roleId: string, permissionIds: string[]) {
    const code = roleId.startsWith("role-") ? roleId.slice(5) : roleId;
    const keys = permissionIds
      .map((p) => (p.startsWith("perm-") ? p.slice(5) : p))
      .filter((k) => (IAM_PERMISSION_KEYS as readonly string[]).includes(k));
    await withTransaction(async (client) => {
      await client.query(`DELETE FROM public.identity_role_permissions WHERE role_key = $1`, [code]);
      for (const k of keys) {
        await client.query(
          `INSERT INTO public.identity_role_permissions (role_key, permission_key) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [code, k]);
      }
    });
    return this.permissionsFor(code);
  }
  async addPermission(roleId: string, permissionId: string) {
    const code = roleId.startsWith("role-") ? roleId.slice(5) : roleId;
    const key = permissionId.startsWith("perm-") ? permissionId.slice(5) : permissionId;
    if (!(IAM_PERMISSION_KEYS as readonly string[]).includes(key)) return null;
    if (!(await this.get(code))) return null;
    await query(
      `INSERT INTO public.identity_role_permissions (role_key, permission_key) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [code, key]);
    return this.permissionsFor(code);
  }
  async removePermission(roleId: string, permissionId: string) {
    const code = roleId.startsWith("role-") ? roleId.slice(5) : roleId;
    const key = permissionId.startsWith("perm-") ? permissionId.slice(5) : permissionId;
    if (!(await this.get(code))) return null;
    await query(
      `DELETE FROM public.identity_role_permissions WHERE role_key = $1 AND permission_key = $2`, [code, key]);
    return this.permissionsFor(code);
  }
  async usersFor(roleId: string) {
    const code = roleId.startsWith("role-") ? roleId.slice(5) : roleId;
    const { rows } = await query<UserRow>(
      `SELECT ${USER_COLS} FROM public.users WHERE role = $1 AND deleted_at IS NULL ORDER BY name LIMIT 500`, [code]);
    return rows.map(toUser);
  }
}

export class PostgresImportRepo implements ImportRepo {
  async list() {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT * FROM public.identity_import_batches ORDER BY executed_at DESC LIMIT 200`);
    return rows.map(toBatch);
  }
  async get(id: string) {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT * FROM public.identity_import_batches WHERE id = $1`, [id]);
    return rows[0] ? toBatch(rows[0]) : null;
  }
  async upsert(batch: ImportBatch) {
    await query(
      `INSERT INTO public.identity_import_batches
         (id, file_name, total_rows, created_count, updated_count, unchanged_count,
          rejected_count, duplicates_count, requires_review_count, status, executed_at, errors, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,NOW())
       ON CONFLICT (id) DO UPDATE SET
         file_name = EXCLUDED.file_name, total_rows = EXCLUDED.total_rows,
         created_count = EXCLUDED.created_count, updated_count = EXCLUDED.updated_count,
         unchanged_count = EXCLUDED.unchanged_count, rejected_count = EXCLUDED.rejected_count,
         duplicates_count = EXCLUDED.duplicates_count, requires_review_count = EXCLUDED.requires_review_count,
         status = EXCLUDED.status, executed_at = EXCLUDED.executed_at, errors = EXCLUDED.errors, updated_at = NOW()`,
      [batch.id, batch.fileName, batch.totalRows, batch.created, batch.updated, batch.unchanged,
       batch.rejected, batch.duplicates, batch.requiresReview, batch.status, batch.executedAt,
       JSON.stringify(batch.errors)]);
    return batch;
  }
}
function toBatch(r: Record<string, unknown>): ImportBatch {
  return {
    id: String(r.id), fileName: String(r.file_name ?? ""),
    totalRows: Number(r.total_rows ?? 0), created: Number(r.created_count ?? 0),
    updated: Number(r.updated_count ?? 0), unchanged: Number(r.unchanged_count ?? 0),
    rejected: Number(r.rejected_count ?? 0), duplicates: Number(r.duplicates_count ?? 0),
    requiresReview: Number(r.requires_review_count ?? 0),
    status: (r.status as ImportBatch["status"]) ?? "pending",
    executedAt: r.executed_at ? new Date(String(r.executed_at)).toISOString() : new Date().toISOString(),
    errors: (r.errors as ImportBatch["errors"]) ?? [],
  };
}

export class PostgresAuditRepo implements AuditRepo {
  async list(type?: AuditEvent["type"]) {
    const { rows } = type
      ? await query<Record<string, unknown>>(
          `SELECT * FROM public.identity_audit_events WHERE type = $1 ORDER BY occurred_at DESC LIMIT 500`, [type])
      : await query<Record<string, unknown>>(
          `SELECT * FROM public.identity_audit_events ORDER BY occurred_at DESC LIMIT 500`);
    return rows.map(toAudit);
  }
  append(event: AuditEvent): void {
    // Fire-and-forget insert; a failed audit write must not break the
    // originating mutation, but it is logged rather than swallowed.
    void query(
      `INSERT INTO public.identity_audit_events (id, type, actor_id, target_id, detail, occurred_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6) ON CONFLICT (id) DO NOTHING`,
      [event.id, event.type, event.actorId, event.targetId, JSON.stringify(event.detail), event.occurredAt],
    ).catch((e) => console.error("[identity-audit] insert failed:", e));
  }
}
function toAudit(r: Record<string, unknown>): AuditEvent {
  return {
    id: String(r.id), type: r.type as AuditEvent["type"],
    actorId: String(r.actor_id ?? "system"), targetId: String(r.target_id ?? ""),
    detail: (r.detail as Record<string, unknown>) ?? {},
    occurredAt: r.occurred_at ? new Date(String(r.occurred_at)).toISOString() : new Date().toISOString(),
  };
}
