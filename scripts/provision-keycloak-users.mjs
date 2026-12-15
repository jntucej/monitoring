#!/usr/bin/env node
/**
 * Idempotent Keycloak user provisioning (Architecture B, pre-live gate).
 *
 * Reads institutional users from gate_monitor (DATABASE_URL or
 * GATE_POSTGRES_URL) and creates matching Keycloak users in realm
 * "college" keyed on users.unique_id (stable institutional username).
 *
 * Invariants (owner decisions 2026-12-15):
 * - NO password credentials: broker-only accounts (Google upstream).
 * - KC username = unique_id (Keycloak lowercases usernames; we send the
 *   DB value verbatim and match case-insensitively on re-runs).
 * - enabled = (users.status = 'ACTIVE'). Disabled institutional accounts
 *   get disabled KC users so they can never broker a login.
 * - emailVerified=false at provision time. It becomes true only via the
 *   Google broker on first login (trustEmail), never asserted here.
 * - NO external_identities rows are written here. Linking happens only
 *   on first verified KC login via keycloak-resolver.ts.
 * - No keycloak_user_index reads/writes (owner decision #4).
 *
 * Usage:
 *   node scripts/provision-keycloak-users.mjs            # dry-run (default)
 *   node scripts/provision-keycloak-users.mjs --apply    # create missing users
 *
 * Env (server-side only, never printed):
 *   DATABASE_URL | GATE_POSTGRES_URL   gate_monitor connection string
 *   KEYCLOAK_ISSUER                     e.g. http://keycloak:8080/realms/college
 *                                       (loopback http://127.0.0.1:8081/realms/college
 *                                        when run on the host)
 *   KEYCLOAK_ADMIN_USERNAME/PASSWORD    realm-master admin (admin-cli grant)
 *                                       Falls back to KEYCLOAK_ADMIN_PASSWORD.
 *   KEYCLOAK_REALM                      default "college"
 */
import pg from "pg";

const apply = process.argv.includes("--apply");
const realm = process.env.KEYCLOAK_REALM || "college";
const issuer = (process.env.KEYCLOAK_ISSUER || "").replace(/\/$/, "");
// Admin API base = issuer origin. KC 26.x admin lives at /admin/realms/*.
const adminBase = issuer ? new URL(issuer).origin : "";
const adminUser = process.env.KEYCLOAK_ADMIN_USERNAME || "admin";
const adminPass = process.env.KEYCLOAK_ADMIN_PASSWORD || "";
const dbUrl = process.env.DATABASE_URL || process.env.GATE_POSTGRES_URL || "";

if (!dbUrl) {
  console.error("DATABASE_URL (or GATE_POSTGRES_URL) is required");
  process.exit(2);
}
if (!issuer || !adminPass) {
  console.error("KEYCLOAK_ISSUER and KC admin password are required");
  process.exit(2);
}

async function adminToken() {
  const res = await fetch(`${adminBase}/realms/master/protocol/openid-connect/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "password",
      client_id: "admin-cli",
      username: adminUser,
      password: adminPass,
    }),
  });
  if (!res.ok) throw new Error(`KC admin token failed (${res.status})`);
  const j = await res.json();
  return j.access_token;
}

const client = new pg.Client({ connectionString: dbUrl });
await client.connect();
const { rows } = await client.query(
  `SELECT unique_id, email, name, status FROM users
    WHERE deleted_at IS NULL AND unique_id IS NOT NULL AND btrim(unique_id) <> ''
    ORDER BY unique_id`,
);
await client.end();

const token = await adminToken();
const H = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

async function findUser(username) {
  const res = await fetch(
    `${adminBase}/admin/realms/${realm}/users?username=${encodeURIComponent(username)}&exact=true`,
    { headers: H },
  );
  if (!res.ok) throw new Error(`KC user lookup failed (${res.status})`);
  const arr = await res.json();
  return arr.find((u) => (u.username || "").toLowerCase() === username.toLowerCase()) ?? null;
}

let wouldCreate = 0, created = 0, skippedExisting = 0, failed = 0;
for (const u of rows) {
  const username = String(u.unique_id);
  const existing = await findUser(username);
  if (existing) {
    skippedExisting++;
    continue;
  }
  wouldCreate++;
  if (!apply) continue;
  const parts = String(u.name || "").trim().split(/\s+/);
  const res = await fetch(`${adminBase}/admin/realms/${realm}/users`, {
    method: "POST",
    headers: H,
    body: JSON.stringify({
      username,
      email: String(u.email || "").trim().toLowerCase() || undefined,
      firstName: parts[0] || username,
      lastName: parts.slice(1).join(" ") || undefined,
      enabled: u.status === "ACTIVE",
      emailVerified: false,
      requiredActions: [],
      attributes: { institutional_unique_id: [username], institutional_status: [String(u.status || "")] },
    }),
  });
  if (res.ok || res.status === 409) {
    created++;
  } else {
    failed++;
    console.error(`create failed for ${username}: ${res.status}`);
  }
}

console.log(
  JSON.stringify(
    { mode: apply ? "apply" : "dry-run", sourceUsers: rows.length, wouldCreate, created, skippedExisting, failed },
    null,
    1,
  ),
);
process.exit(failed > 0 ? 1 : 0);
