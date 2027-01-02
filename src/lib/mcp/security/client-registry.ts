// src/lib/mcp/security/client-registry.ts
// External MCP Client Identity Registry — Phase 1 of the security plan.
//
// Every external integration gets a DISTINCT client identity: client_id,
// owner (authenticated CEJOS user), approved scopes, exact redirect URIs,
// expiry, and status (active | suspended | revoked). Revoking one client
// never affects another — authorizations are independently manageable.
//
// Secrets are stored as SHA-256 hashes (constant-time compared) and are
// NEVER retrievable in plaintext after registration. The plaintext secret
// is returned exactly once, at creation.
//
// Storage: in-memory Map for the development phase, with a DB-backed
// persistence hook (persistClient) so the registry can be wired to
// public.external_mcp_clients without changing the public API. The kill
// switch is process-global and independent of individual clients.

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";

import { isExternalReadOnlyTool } from "../external-read-only-registry";

// ── Types ────────────────────────────────────────────────────────────────────

export type ExternalClientStatus = "active" | "suspended" | "revoked";

export interface ExternalClientRecord {
  clientId: string;
  name: string;
  ownerId: string;
  redirectUris: string[];
  scopes: string[];
  status: ExternalClientStatus;
  createdAt: string;
  expiresAt: string | null;
  lastActivityAt: string | null;
  /** SHA-256 hex of the client secret. Never the plaintext. */
  secretHash: string;
  /**
   * Explicit tool allowlist. NULL = all tools allowed by scopes (legacy).
   * [] = no tools. Array = exact registered tool names.
   */
  toolGrants?: string[] | null;
  statusReason: string | null;
  statusChangedAt: string | null;
  statusChangedBy: string | null;
}

export interface RegisterClientInput {
  name: string;
  ownerId: string;
  redirectUris: string[];
  scopes: string[];
  /** Role of the registering principal — recorded for audit only. */
  createdByRole: string;
  /** Bounded lifetime (ISO date). Defaults to null (no expiry). */
  expiresAt?: string | null;
  /** Optional explicit tool allowlist. null = all scope-allowed tools. */
  toolGrants?: string[] | null;
}

export interface RegisterClientResult {
  clientId: string;
  /** Plaintext secret — returned ONCE, never stored or retrievable again. */
  clientSecret: string;
  client: ExternalClientRecord;
}

/** Reserved scope the emergency kill switch enforces (plan §9/§12). */
export const EXTERNAL_MCP_DISABLED_SCOPE = "external_mcp:disabled";

// ── In-memory store (dev phase; DB hook below) ──────────────────────────────

const clients = new Map<string, ExternalClientRecord>();

/** Optional DB persistence hook — set by the caller when wiring to Postgres. */
let persistClientHook: ((record: ExternalClientRecord) => Promise<void>) | null = null;
export function setClientPersistenceHook(
  hook: ((record: ExternalClientRecord) => Promise<void>) | null,
): void {
  persistClientHook = hook;
}

async function persist(record: ExternalClientRecord): Promise<void> {
  if (persistClientHook) {
    try {
      await persistClientHook(record);
    } catch {
      // Persistence failure must not break the in-memory registry during
      // the dev phase; the audit trail records the attempt.
    }
  }
}

// ── Secret hashing ───────────────────────────────────────────────────────────

function hashSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

function secretsEqual(a: string, b: string): boolean {
  const ha = Buffer.from(hashSecret(a), "hex");
  const hb = Buffer.from(hashSecret(b), "hex");
  return ha.length === hb.length && timingSafeEqual(ha, hb);
}

// ── Validation ───────────────────────────────────────────────────────────────

function validateRedirectUri(uri: string): void {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(`Invalid redirect URI: ${uri}`);
  }
  const isLocalhost =
    parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !isLocalhost) {
    throw new Error(
      `Redirect URI must be https (or localhost for development): ${uri}`,
    );
  }
}

// ── Public API ───────────────────────────────────────────────────────────────

export async function registerExternalClient(
  input: RegisterClientInput,
): Promise<RegisterClientResult> {
  const name = (input.name ?? "").trim();
  if (!name) throw new Error("Client name is required");
  const ownerId = (input.ownerId ?? "").trim();
  if (!ownerId) throw new Error("Client owner (user id) is required");
  if (!Array.isArray(input.redirectUris) || input.redirectUris.length === 0) {
    throw new Error("At least one redirect URI is required");
  }
  for (const uri of input.redirectUris) validateRedirectUri(uri);
  if (!Array.isArray(input.scopes) || input.scopes.length === 0) {
    throw new Error("At least one scope is required");
  }
  if (input.toolGrants !== undefined && input.toolGrants !== null) {
    if (!Array.isArray(input.toolGrants) || input.toolGrants.some((t) => typeof t !== "string" || !t)) {
      throw new Error("toolGrants must be null, [], or an array of tool names");
    }
    for (const tool of input.toolGrants) {
      if (!isExternalReadOnlyTool(tool)) {
        throw new Error(`Unknown tool grant: ${tool}`);
      }
    }
  }

  const clientId = randomUUID();
  const clientSecret = `cejs_${randomUUID().replace(/-/g, "")}${randomUUID().replace(/-/g, "")}`;
  const record: ExternalClientRecord = {
    clientId,
    name,
    ownerId,
    redirectUris: [...input.redirectUris],
    scopes: [...input.scopes],
    toolGrants: input.toolGrants ?? null,
    status: "active",
    createdAt: new Date().toISOString(),
    expiresAt: input.expiresAt ?? null,
    lastActivityAt: null,
    secretHash: hashSecret(clientSecret),
    statusReason: null,
    statusChangedAt: null,
    statusChangedBy: null,
  };

  clients.set(clientId, record);
  await persist(record);
  return { clientId, clientSecret, client: record };
}

export async function getExternalClient(
  clientId: string,
): Promise<ExternalClientRecord | null> {
  return clients.get(clientId) ?? null;
}

export async function listExternalClientsForOwner(
  ownerId: string,
): Promise<ExternalClientRecord[]> {
  return [...clients.values()].filter((c) => c.ownerId === ownerId);
}

export async function verifyClientSecret(
  clientId: string,
  secret: string,
): Promise<boolean> {
  const record = clients.get(clientId);
  if (!record) return false;
  if (record.status !== "active") return false;
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return false;
  }
  return secretsEqual(record.secretHash, hashSecret(secret));
}

export async function touchClientActivity(clientId: string): Promise<void> {
  const record = clients.get(clientId);
  if (!record) return;
  record.lastActivityAt = new Date().toISOString();
}

export async function suspendExternalClient(
  clientId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const record = clients.get(clientId);
  if (!record) throw new Error(`Unknown client: ${clientId}`);
  if (record.status === "revoked") {
    throw new Error(`Client ${clientId} is already revoked`);
  }
  record.status = "suspended";
  record.statusReason = reason;
  record.statusChangedAt = new Date().toISOString();
  record.statusChangedBy = actedBy;
  await persist(record);
}

export async function revokeExternalClient(
  clientId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const record = clients.get(clientId);
  if (!record) throw new Error(`Unknown client: ${clientId}`);
  record.status = "revoked";
  record.statusReason = reason;
  record.statusChangedAt = new Date().toISOString();
  record.statusChangedBy = actedBy;
  await persist(record);
}

export async function reactivateExternalClient(
  clientId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const record = clients.get(clientId);
  if (!record) throw new Error(`Unknown client: ${clientId}`);
  if (record.status === "revoked") {
    throw new Error(`Client ${clientId} is revoked; revocations are final`);
  }
  record.status = "active";
  record.statusReason = reason;
  record.statusChangedAt = new Date().toISOString();
  record.statusChangedBy = actedBy;
  await persist(record);
}

export async function setExternalClientToolGrants(
  clientId: string,
  toolGrants: string[] | null,
  actedBy: string,
): Promise<ExternalClientRecord> {
  const record = clients.get(clientId);
  if (!record) throw new Error(`Unknown client: ${clientId}`);
  if (toolGrants !== null) {
    for (const tool of toolGrants) {
      if (!isExternalReadOnlyTool(tool)) {
        throw new Error(`Unknown tool grant: ${tool}`);
      }
    }
  }
  record.toolGrants = toolGrants;
  await persist(record);
  return record;
}

export async function rotateExternalClientSecret(clientId: string): Promise<string> {
  const record = clients.get(clientId);
  if (!record) throw new Error(`Unknown client: ${clientId}`);
  const secret = `cejs_${randomUUID().replace(/-/g, "")}${randomUUID().replace(/-/g, "")}`;
  record.secretHash = hashSecret(secret);
  await persist(record);
  return secret;
}

// ── Global kill switch (independent of client records) ──────────────────────

let externalMcpDisabled = false;
let killSwitchInfo: { disabledAt: string; reason: string; actedBy: string } | null = null;

export function isExternalMcpDisabled(): boolean {
  return externalMcpDisabled;
}

export function getKillSwitchInfo(): typeof killSwitchInfo {
  return killSwitchInfo;
}

export function setExternalMcpDisabled(
  disabled: boolean,
  reason: string,
  actedBy: string,
): void {
  externalMcpDisabled = disabled;
  killSwitchInfo = disabled
    ? { disabledAt: new Date().toISOString(), reason, actedBy }
    : null;
}

// ── Test/dev helper ──────────────────────────────────────────────────────────

export function __resetClientRegistryForTests(): void {
  clients.clear();
  externalMcpDisabled = false;
  killSwitchInfo = null;
  persistClientHook = null;
}

/**
 * Hydrate a client record from the DB into the in-memory registry at startup.
 * Used by persistence.ts loadPersistedClients(). Does NOT trigger the
 * persistence hook (avoids a write-back loop).
 */
export function hydrateClientFromDb(record: {
  clientId: string;
  name: string;
  ownerId: string;
  redirectUris: string[] | string;
  scopes: string[] | string;
  status: ExternalClientStatus;
  createdAt: string | Date;
  expiresAt: string | Date | null;
  lastActivityAt: string | Date | null;
  secretHash: string;
  statusReason: string | null;
  statusChangedAt: string | Date | null;
  statusChangedBy: string | null;
  toolGrants?: string[] | string | null;
}): void {
  const parseJson = (v: string[] | string): string[] =>
    Array.isArray(v) ? v : JSON.parse(v || "[]");
  const toIso = (v: string | Date | null): string | null =>
    v === null ? null : v instanceof Date ? v.toISOString() : String(v);
  const parseGrants = (v: string[] | string | null | undefined): string[] | null => {
    if (v === null || v === undefined) return null;
    return parseJson(v);
  };

  clients.set(record.clientId, {
    clientId: record.clientId,
    name: record.name,
    ownerId: record.ownerId,
    redirectUris: parseJson(record.redirectUris),
    scopes: parseJson(record.scopes),
    status: record.status,
    createdAt: toIso(record.createdAt) ?? new Date().toISOString(),
    expiresAt: toIso(record.expiresAt),
    lastActivityAt: toIso(record.lastActivityAt),
    secretHash: record.secretHash,
    statusReason: record.statusReason,
    statusChangedAt: toIso(record.statusChangedAt),
    statusChangedBy: record.statusChangedBy,
    toolGrants: parseGrants(record.toolGrants),
  });
}