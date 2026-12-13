/**
 * Deterministic mock dataset for the identity module.
 *
 * Institutional records without real personal information. Mixed statuses,
 * linked/unlinked identities, auth history, import batches, audit events.
 * Seeded so results are stable across reloads (deterministic ids).
 */

import type {
  InstitutionalUser,
  ExternalIdentity,
  IdentitySession,
  AuditEvent,
  ImportBatch,
  IdentityProvider,
  Role,
  Permission,
} from "./types";

// ── Helpers ───────────────────────────────────────────────────────────

function iso(daysAgo: number, hour = 9): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 15, 0, 0);
  return d.toISOString();
}

// ── Users (30 deterministic records) ─────────────────────────────────

const depts = ["CSE", "ECE", "MECH", "CIVIL", "ADMIN", "LIBRARY"];
const statuses: InstitutionalUser["status"][] = [
  "active", "active", "active", "active", "active",
  "inactive", "suspended", "pending_approval", "provisioned",
];
const roleByType: Record<string, string> = {
  student: "student",
  faculty: "faculty",
  staff: "staff",
  admin: "admin",
};

function makeUsers(): InstitutionalUser[] {
  const users: InstitutionalUser[] = [];
  const types: Array<{ type: InstitutionalUser["user_type"]; prefix: string; count: number }> = [
    { type: "student", prefix: "STU", count: 16 },
    { type: "faculty", prefix: "FAC", count: 6 },
    { type: "staff", prefix: "STF", count: 5 },
    { type: "admin", prefix: "ADM", count: 3 },
  ];
  for (const t of types) {
    for (let i = 1; i <= t.count; i++) {
      const n = i;
      const idx = users.length;
      const status = idx < 10 ? "active" : statuses[idx % statuses.length];
      users.push({
        id: `usr-${t.prefix.toLowerCase()}-${String(n).padStart(3, "0")}`,
        institutionalId: `${t.prefix}-${2024}-${String(n).padStart(4, "0")}`,
        email: `${t.prefix.toLowerCase()}.${String(n).padStart(3, "0")}@jntucej.ac.in`,
        fullName: `${t.type === "student" ? "Student" : t.type === "faculty" ? "Dr. Faculty" : t.type === "staff" ? "Staff" : "Admin"} ${String(n).padStart(3, "0")}`,
        role: roleByType[t.type],
        department: depts[idx % depts.length],
        designation: t.type === "faculty" ? "Assistant Professor" : t.type === "staff" ? "Clerk" : null,
        user_type: t.type,
        status,
        academicYear: t.type === "student" ? "2024-28" : null,
        phone: null,
        externalReference: null,
        lastLoginAt: status === "active" ? iso(idx % 7, 9 + (idx % 8)) : null,
        createdAt: iso(200 + idx),
        updatedAt: iso(idx % 30),
      });
    }
  }
  return users;
}

// ── External identities (subset linked, some unlinked/conflict) ─────

function makeIdentities(users: InstitutionalUser[]): ExternalIdentity[] {
  const out: ExternalIdentity[] = [];
  users.forEach((u, i) => {
    // First 12 get a linked Google identity; 2 unlinked; 1 conflict
    if (i < 12) {
      out.push({
        id: `ext-google-${i}`,
        userId: u.id,
        provider: "google",
        externalSubject: `google-sub-${u.institutionalId.toLowerCase()}`,
        verifiedEmail: u.email,
        linkStatus: "linked",
        linkedAt: iso(100 + i),
        unlinkedAt: null,
        lastAuthAt: iso(i % 5, 8 + (i % 9)),
      });
    } else if (i === 12) {
      out.push({
        id: `ext-google-${i}`,
        userId: u.id,
        provider: "google",
        externalSubject: `google-sub-${u.institutionalId.toLowerCase()}`,
        verifiedEmail: u.email,
        linkStatus: "unlinked",
        linkedAt: null,
        unlinkedAt: iso(20),
        lastAuthAt: null,
      });
    } else if (i === 13) {
      out.push({
        id: `ext-google-${i}`,
        userId: u.id,
        provider: "google",
        externalSubject: `google-sub-${u.institutionalId.toLowerCase()}`,
        verifiedEmail: u.email,
        linkStatus: "conflict",
        linkedAt: null,
        unlinkedAt: null,
        lastAuthAt: null,
      });
    }
  });
  return out;
}

// ── Sessions ──────────────────────────────────────────────────────────

function makeSessions(users: InstitutionalUser[]): IdentitySession[] {
  const active = users.filter((u) => u.status === "active").slice(0, 8);
  return active.map((u, i) => ({
    id: `ses-${i}`,
    userId: u.id,
    sessionIdMasked: `••••${(i + 1).toString().padStart(4, "0")}`,
    device: i % 3 === 0 ? "Windows 11" : i % 3 === 1 ? "macOS 14" : "Linux 6.x",
    browser: i % 2 === 0 ? "Chrome 148" : "Firefox 142",
    lastActivityAt: iso(0, 8 + i),
    createdAt: iso(i + 2),
    expiresAt: iso(-7, 9), // future
    status: i % 4 === 3 ? "expired" : i % 5 === 4 ? "revoked" : "active",
  }));
}

// ── Providers ────────────────────────────────────────────────────────

export function makeProviders(): IdentityProvider[] {
  return [
    {
      id: "prov-google",
      kind: "google",
      name: "Google Workspace",
      status: "simulated",
      clientId: "google-client-id-placeholder.apps.googleusercontent.com",
      issuerUrl: "https://accounts.google.com",
      redirectUri: "/identity/sso/callback/google",
      scopes: ["openid", "email", "profile"],
      pkceMethod: "S256",
      enabled: true,
      lastSyncAt: iso(1, 6),
    },
    {
      id: "prov-keycloak",
      kind: "keycloak",
      name: "Keycloak Identity Broker",
      status: "unavailable",
      clientId: "keycloak-realm-client",
      issuerUrl: "https://sso.jntucej.ac.in/realms/cej",
      redirectUri: "/identity/sso/callback/keycloak",
      scopes: ["openid", "email", "profile"],
      pkceMethod: "S256",
      enabled: false,
      lastSyncAt: null,
    },
  ];
}

// ── Roles & permissions ──────────────────────────────────────────────

export function makeRoles(users: InstitutionalUser[]): Role[] {
  const keys = ["student", "faculty", "staff", "admin", "supervisor"];
  return keys.map((k, i) => ({
    id: `role-${k}`,
    name: k.charAt(0).toUpperCase() + k.slice(1),
    roleKey: k,
    description: `${k} institutional role`,
    permissionCount: 4 + i,
    assignedUserCount: users.filter((u) => u.role === k).length,
    active: true,
  }));
}

export function makePermissions(): Permission[] {
  const cats: Record<string, string[]> = {
    identity: ["view_users", "manage_users", "provision_users"],
    sso: ["view_providers", "manage_sso", "diagnostics"],
    audit: ["view_audit", "export_audit"],
    session: ["view_sessions", "revoke_sessions"],
  };
  const perms: Permission[] = [];
  let n = 0;
  for (const [category, keys] of Object.entries(cats)) {
    for (const key of keys) {
      perms.push({ id: `perm-${n++}`, key, label: key.replace(/_/g, " "), category });
    }
  }
  return perms;
}

// ── Import batches ───────────────────────────────────────────────────

export function makeImports(): ImportBatch[] {
  return [
    {
      id: "imp-001",
      fileName: "students_2024.csv",
      totalRows: 500,
      created: 480,
      updated: 12,
      unchanged: 8,
      rejected: 3,
      duplicates: 5,
      requiresReview: 2,
      status: "completed",
      executedAt: iso(30),
      errors: [{ row: 142, field: "email", reason: "invalid format" }],
    },
    {
      id: "imp-002",
      fileName: "faculty_2025.csv",
      totalRows: 60,
      created: 55,
      updated: 4,
      unchanged: 1,
      rejected: 0,
      duplicates: 0,
      requiresReview: 0,
      status: "completed",
      executedAt: iso(12),
      errors: [],
    },
  ];
}

// ── Audit events ────────────────────────────────────────────────────

export function makeAudit(users: InstitutionalUser[]): AuditEvent[] {
  const events: AuditEvent[] = [
    { id: "aud-001", type: "login_success", actorId: "system", targetId: users[0].id, detail: { method: "mock" }, occurredAt: iso(0, 9) },
    { id: "aud-002", type: "login_failure", actorId: "system", targetId: "unknown", detail: { reason: "inactive_account" }, occurredAt: iso(0, 8) },
    { id: "aud-003", type: "user_created", actorId: "usr-admin-001", targetId: users[5].id, detail: { source: "import" }, occurredAt: iso(1) },
    { id: "aud-004", type: "identity_linked", actorId: "system", targetId: users[0].id, detail: { provider: "google" }, occurredAt: iso(2) },
    { id: "aud-005", type: "account_suspended", actorId: "usr-admin-001", targetId: users[6].id, detail: { reason: "policy" }, occurredAt: iso(4) },
    { id: "aud-006", type: "import_executed", actorId: "usr-admin-001", targetId: "imp-002", detail: { rows: 60 }, occurredAt: iso(12) },
  ];
  return events;
}

// ── Aggregate seed ──────────────────────────────────────────────────

export interface SeedData {
  users: InstitutionalUser[];
  identities: ExternalIdentity[];
  sessions: IdentitySession[];
  providers: IdentityProvider[];
  roles: Role[];
  permissions: Permission[];
  imports: ImportBatch[];
  audit: AuditEvent[];
}

export function seedDataset(): SeedData {
  const users = makeUsers();
  return {
    users,
    identities: makeIdentities(users),
    sessions: makeSessions(users),
    providers: makeProviders(),
    roles: makeRoles(users),
    permissions: makePermissions(),
    imports: makeImports(),
    audit: makeAudit(users),
  };
}
