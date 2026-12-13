/**
 * College Identity & Access Management — domain types.
 *
 * Typed entities for the IAM module. These are NEW to the monitoring project
 * and do not redefine the existing `ROLES` registry (src/lib/roles.ts).
 * The `role` string here refers to the existing institutional role keys.
 */

// ── Account lifecycle states ──────────────────────────────────────────

export type AccountStatus =
  | "active"
  | "inactive"
  | "suspended"
  | "pending_approval"
  | "provisioned"
  | "deactivated";

export type IdentityLinkStatus = "linked" | "unlinked" | "conflict";

// ── Institutional user ────────────────────────────────────────────────

export interface InstitutionalUser {
  /** Internal identity — the canonical institutional user id. */
  id: string;
  institutionalId: string; // e.g. "STU-2024-001"
  email: string;
  fullName: string;
  /** Existing institutional role key (lowercase, matches ROLES registry). */
  role: string;
  department: string | null;
  designation: string | null;
  user_type: "student" | "faculty" | "staff" | "admin" | "other";
  status: AccountStatus;
  academicYear: string | null;
  phone: string | null;
  externalReference: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── External identity (Google / OIDC) ────────────────────────────────

export interface ExternalIdentity {
  id: string;
  userId: string;
  provider: "google" | "keycloak" | "oidc";
  /** Google `sub` — the stable external identity identifier. */
  externalSubject: string;
  verifiedEmail: string;
  linkStatus: IdentityLinkStatus;
  linkedAt: string | null;
  unlinkedAt: string | null;
  lastAuthAt: string | null;
}

// ── Roles & permissions ──────────────────────────────────────────────

export interface Role {
  id: string;
  name: string;
  /** Existing institutional role key. */
  roleKey: string;
  description: string;
  permissionCount: number;
  assignedUserCount: number;
  active: boolean;
}

export interface Permission {
  id: string;
  key: string;
  label: string;
  category: string;
}

// ── Identity providers ───────────────────────────────────────────────

export type ProviderKind = "google" | "keycloak" | "oidc";
export type ProviderStatus = "simulated" | "configured" | "unavailable";

export interface IdentityProvider {
  id: string;
  kind: ProviderKind;
  name: string;
  status: ProviderStatus;
  /** Public identifier only. Secrets are server-side and never exposed. */
  clientId: string;
  issuerUrl: string | null;
  redirectUri: string | null;
  scopes: string[];
  pkceMethod: "S256" | "plain";
  enabled: boolean;
  lastSyncAt: string | null;
}

// ── Sessions ──────────────────────────────────────────────────────────

export type SessionStatus = "active" | "revoked" | "expired";

export interface IdentitySession {
  id: string;
  userId: string;
  /** Masked — never the raw token. */
  sessionIdMasked: string;
  device: string;
  browser: string;
  lastActivityAt: string;
  createdAt: string;
  expiresAt: string;
  status: SessionStatus;
}

// ── Audit events (append-only) ───────────────────────────────────────

export type AuditEventType =
  | "login_success"
  | "login_failure"
  | "identity_linked"
  | "identity_unlinked"
  | "user_created"
  | "user_updated"
  | "role_changed"
  | "account_suspended"
  | "session_revoked"
  | "import_executed"
  | "provider_updated";

export interface AuditEvent {
  id: string;
  type: AuditEventType;
  actorId: string;
  targetId: string;
  detail: Record<string, unknown>;
  occurredAt: string;
}

// ── Import batches ────────────────────────────────────────────────────

export interface ImportRow {
  institutionalId: string;
  email: string;
  fullName: string;
  department: string;
  designation: string;
  user_type: string;
  status: string;
  academicYear: string;
  phone?: string;
  externalReference?: string;
}

export type ImportResultKind =
  | "created"
  | "updated"
  | "unchanged"
  | "rejected"
  | "duplicate"
  | "requires_review";

export interface ImportBatch {
  id: string;
  fileName: string;
  totalRows: number;
  created: number;
  updated: number;
  unchanged: number;
  rejected: number;
  duplicates: number;
  requiresReview: number;
  status: "completed" | "failed" | "partial" | "pending";
  executedAt: string;
  errors: Array<{ row: number; field: string; reason: string }>;
}

// ── Dashboard ────────────────────────────────────────────────────────

export interface DashboardSummary {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  pendingUsers: number;
  linkedIdentities: number;
  unlinkedAccounts: number;
  failedAuthEvents: number;
}

// ── Domain event (typed) ─────────────────────────────────────────────

export interface IdentityEvent {
  eventId: string;
  eventType:
    | "identity.user.created"
    | "identity.user.updated"
    | "identity.user.activated"
    | "identity.user.deactivated"
    | "identity.user.suspended"
    | "identity.user.role.assigned"
    | "identity.user.role.removed"
    | "identity.external_identity.linked"
    | "identity.external_identity.unlinked"
    | "identity.external_identity.link_rejected"
    | "identity.authentication.succeeded"
    | "identity.authentication.failed"
    | "identity.session.revoked"
    | "identity.import.started"
    | "identity.import.completed"
    | "identity.import.failed"
    | "identity.provider.updated"
    | "identity.provider.validated";
  timestamp: string;
  actorId: string;
  targetId: string;
  correlationId: string;
  payload: Record<string, unknown>;
  source: "server" | "mock";
}
