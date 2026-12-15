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

const EXTID_COLS = `id, user_id, provider, provider_subject, provider_email, email_verified, status, linked_at, unlinked_at, last_auth_at`;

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
      `UPDATE external_identities SET status = 'unlinked', unlinked_at = now(), updated_at = now()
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
  expiresAt: string;
}

export async function storeSsoNonce(n: SsoNonce): Promise<void> {
  await query(
    `INSERT INTO sso_nonce_store (id, code_verifier, user_email_hint, expires_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET code_verifier = EXCLUDED.code_verifier,
       user_email_hint = EXCLUDED.user_email_hint, expires_at = EXCLUDED.expires_at`,
    [n.state, n.codeVerifier, n.userEmailHint ?? null, n.expiresAt],
  );
}

export async function consumeSsoNonce(state: string): Promise<SsoNonce | null> {
  type NonceRow = { state: string; codeVerifier: string; userEmailHint: string | null; expiresAt: string };
  const res = await query<NonceRow>(
    `SELECT id AS state, code_verifier AS "codeVerifier", user_email_hint AS "userEmailHint",
            expires_at AS "expiresAt"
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
