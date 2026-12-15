/**
 * Keycloak-backed identity resolution (architecture B) — live gate_monitor.
 *
 * Source of truth stays Postgres `users`. This module maps a VERIFIED
 * Keycloak ID token to an institutional account:
 *
 *   1. Lookup by KC subject in external_identities
 *      (provider='keycloak', provider_subject=<Keycloak sub>).
 *   2. First login: match by lower(users.email) == verified email, require
 *      users.status='ACTIVE', then link INSERT ... ON CONFLICT DO NOTHING
 *      (idempotent; UNIQUE(provider, provider_subject) is the guard).
 *   3. Roles always come from users.role / user_roles — never from claims.
 *
 * Google's upstream subject is never stored here; Keycloak owns brokering.
 * No keycloak_user_index table is used (owner decision 2026-12-15 #4):
 * users.unique_id is the stable institutional username in Keycloak.
 */

import { randomUUID } from "node:crypto";
import { query } from "@/lib/postgres";

export interface InstitutionalAccount {
  id: string;
  uniqueId: string | null;
  email: string;
  name: string | null;
  role: string;
  roles: string[];
  status: string;
  onboardedAt: string | null;
  sessionVersion: number;
}

export type ResolveResult =
  | { kind: "returning"; account: InstitutionalAccount }
  | { kind: "first_link"; account: InstitutionalAccount }
  | { kind: "denied"; reason: "unknown_subject_and_email" | "inactive_account" | "subject_conflict" | "email_conflict" };

const ACCOUNT_COLS = `u.id, u.unique_id, u.email, u.name, u.role, u.status, u.onboarded_at, u.session_version`;

async function loadAccount(userId: string): Promise<InstitutionalAccount | null> {
  const res = await query<Record<string, unknown>>(
    `SELECT ${ACCOUNT_COLS} FROM users u WHERE u.id = $1 AND u.deleted_at IS NULL LIMIT 1`,
    [userId],
  );
  const r = res.rows[0];
  if (!r) return null;
  const rolesRes = await query<{ role: string }>(
    `SELECT role FROM user_roles WHERE user_id = $1`,
    [userId],
  );
  const roles = rolesRes.rows.map((x) => x.role);
  const primary = String(r.role ?? "");
  if (primary && !roles.includes(primary)) roles.push(primary);
  return {
    id: String(r.id),
    uniqueId: (r.unique_id as string | null) ?? null,
    email: String(r.email ?? ""),
    name: (r.name as string | null) ?? null,
    role: primary,
    roles,
    status: String(r.status ?? ""),
    onboardedAt: (r.onboarded_at as string | null) ?? null,
    sessionVersion: Number(r.session_version ?? 0),
  };
}

/**
 * Resolve + link-on-first-login. `kcSubject` is the Keycloak ID-token `sub`;
 * `verifiedEmail` must already be asserted `email_verified=true` upstream.
 * Idempotent: a repeat call for the same subject returns "returning".
 */
export async function resolveKeycloakIdentity(opts: {
  kcSubject: string;
  verifiedEmail: string;
}): Promise<ResolveResult> {
  const email = opts.verifiedEmail.trim().toLowerCase();

  // Returning user: subject already linked.
  const bySubject = await query<{ user_id: string }>(
    `SELECT user_id FROM external_identities
     WHERE provider = 'keycloak' AND provider_subject = $1 AND status = 'linked' LIMIT 1`,
    [opts.kcSubject],
  );
  if (bySubject.rows[0]) {
    const account = await loadAccount(bySubject.rows[0].user_id);
    if (!account) return { kind: "denied", reason: "unknown_subject_and_email" };
    if (account.status !== "ACTIVE") return { kind: "denied", reason: "inactive_account" };
    return { kind: "returning", account };
  }

  // First login: match institutional account by verified email.
  const byEmail = await query<{ id: string }>(
    `SELECT id FROM users WHERE lower(email) = $1 AND deleted_at IS NULL LIMIT 1`,
    [email],
  );
  const matched = byEmail.rows[0];
  if (!matched) return { kind: "denied", reason: "unknown_subject_and_email" };

  const account = await loadAccount(matched.id);
  if (!account) return { kind: "denied", reason: "unknown_subject_and_email" };
  if (account.status !== "ACTIVE") return { kind: "denied", reason: "inactive_account" };

  // Same subject linked to a DIFFERENT account (race) or this account
  // already linked to a DIFFERENT KC subject for that email -> conflict,
  // never silent re-link. UNIQUE constraints are the backstop.
  const existingForUser = await query<{ provider_subject: string }>(
    `SELECT provider_subject FROM external_identities
     WHERE user_id = $1 AND provider = 'keycloak' AND status = 'linked' LIMIT 1`,
    [account.id],
  );
  if (existingForUser.rows[0] && existingForUser.rows[0].provider_subject !== opts.kcSubject) {
    return { kind: "denied", reason: "email_conflict" };
  }

  const inserted = await query<{ user_id: string }>(
    `INSERT INTO external_identities
       (id, user_id, provider, provider_subject, provider_email, email_verified, status, linked_at)
     VALUES ($1, $2, 'keycloak', $3, $4, true, 'linked', now())
     ON CONFLICT (provider, provider_subject) DO NOTHING
     RETURNING user_id`,
    [randomUUID(), account.id, opts.kcSubject, email],
  );

  if (!inserted.rows[0]) {
    // Lost the race: re-read the winner and decide.
    const winner = await query<{ user_id: string }>(
      `SELECT user_id FROM external_identities
       WHERE provider = 'keycloak' AND provider_subject = $1 LIMIT 1`,
      [opts.kcSubject],
    );
    if (winner.rows[0]?.user_id === account.id) return { kind: "returning", account };
    return { kind: "denied", reason: "subject_conflict" };
  }

  return { kind: "first_link", account };
}
