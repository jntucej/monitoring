// src/lib/mcp/security/persistence.ts
// DB persistence wiring for the external MCP security layer.
//
// This module connects the in-memory security registries (client registry,
// audit trail, incident log) to Postgres so state survives restarts and is
// queryable by the Security Operations UI / audit tooling.
//
// DESIGN:
//   - All writes are best-effort: a persistence failure is recorded via
//     telemetry (recordMcpAuditWriteFailure) but NEVER breaks request handling.
//   - The in-memory structures remain authoritative for the dev phase; the DB
//     mirror is additive. On the test server, the DB becomes the source of
//     truth for audit + clients.
//   - Idempotent: safe to call installSecurityPersistence() multiple times.
//   - No production access: this module is only imported by the gateway
//     bootstrap, which runs in whatever environment the app is deployed to.
//     It does NOT connect to production or start any service.
//
// Tables (created by migration 20281229000001_external_mcp_security.sql):
//   external_mcp_clients, external_mcp_audit, external_mcp_incidents

import { query } from "@/lib/postgres";
import { setClientPersistenceHook } from "./client-registry";
import { setAuditPersistenceHook } from "./audit-trail";
import { recordMcpAuditWriteFailure } from "./telemetry";
import type { ExternalClientRecord } from "./client-registry";
import type { AuditRecord } from "./audit-trail";

let installed = false;

/**
 * Install DB persistence hooks for the client registry and audit trail.
 * Safe to call multiple times (idempotent). Returns true if hooks were
 * installed, false if already installed.
 */
export function installSecurityPersistence(): boolean {
  if (installed) return false;
  installed = true;
  installHooks();
  return true;
}

/** Reset the install latch + hooks (test helper). */
export function __resetSecurityPersistenceForTests(): void {
  installed = false;
  setClientPersistenceHook(null);
  setAuditPersistenceHook(null);
}

function installHooks(): void {

  // ── Client registry persistence ──────────────────────────────────────────
  setClientPersistenceHook(async (record: ExternalClientRecord) => {
    try {
      await query(
        `INSERT INTO public.external_mcp_clients
           (client_id, name, owner_id, redirect_uris, scopes, tool_grants, status,
            created_at, expires_at, last_activity_at, secret_hash,
            status_reason, status_changed_at, status_changed_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         ON CONFLICT (client_id) DO UPDATE SET
           name = EXCLUDED.name,
           redirect_uris = EXCLUDED.redirect_uris,
           scopes = EXCLUDED.scopes,
           tool_grants = EXCLUDED.tool_grants,
           status = EXCLUDED.status,
           expires_at = EXCLUDED.expires_at,
           last_activity_at = EXCLUDED.last_activity_at,
           status_reason = EXCLUDED.status_reason,
           status_changed_at = EXCLUDED.status_changed_at,
           status_changed_by = EXCLUDED.status_changed_by`,
        [
          record.clientId,
          record.name,
          record.ownerId,
          JSON.stringify(record.redirectUris),
          JSON.stringify(record.scopes),
          JSON.stringify(record.toolGrants ?? null),
          record.status,
          record.createdAt,
          record.expiresAt,
          record.lastActivityAt,
          record.secretHash,
          record.statusReason,
          record.statusChangedAt,
          record.statusChangedBy,
        ],
      );
    } catch {
      // Best-effort: record the failure, never break the request.
      recordMcpAuditWriteFailure();
    }
  });

  // ── Audit trail persistence ──────────────────────────────────────────────
  setAuditPersistenceHook(async (record: AuditRecord) => {
    try {
      await query(
        `INSERT INTO public.external_mcp_audit
           (id, sequence, timestamp, event_type, client_id, user_id, tool,
            resource_category, authorization, reason, records_returned,
            duration_ms, correlation_id, policy_version, previous_hash, hash)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (id) DO NOTHING`,
        [
          record.id,
          record.sequence,
          record.timestamp,
          record.eventType,
          record.clientId,
          record.userId,
          record.tool,
          record.resourceCategory,
          record.authorization,
          record.reason,
          record.recordsReturned,
          record.durationMs,
          record.correlationId,
          record.policyVersion,
          record.previousHash,
          record.hash,
        ],
      );
    } catch {
      // Audit persistence failure is security-relevant: record it and fail
      // closed for protected operations (the caller checks the counter).
      recordMcpAuditWriteFailure();
    }
  });
}

/**
 * Load persisted clients from the DB into the in-memory registry at startup.
 * Call once during app bootstrap. Best-effort: returns the number loaded.
 */
export async function loadPersistedClients(): Promise<number> {
  try {
    const { rows } = await query(
      `SELECT client_id, name, owner_id, redirect_uris, scopes, status,
              created_at, expires_at, last_activity_at, secret_hash,
              status_reason, status_changed_at, status_changed_by, tool_grants
         FROM public.external_mcp_clients`,
    );
    // The registry's in-memory Map is private; we re-register via the public
    // API. For simplicity, we expose a hydrate function on the registry.
    const { hydrateClientFromDb } = await import("./client-registry");
    let count = 0;
    for (const row of rows) {
      hydrateClientFromDb({
        clientId: row.client_id,
        name: row.name,
        ownerId: row.owner_id,
        redirectUris: row.redirect_uris,
        scopes: row.scopes,
        status: row.status,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        lastActivityAt: row.last_activity_at,
        secretHash: row.secret_hash,
        statusReason: row.status_reason,
        statusChangedAt: row.status_changed_at,
        statusChangedBy: row.status_changed_by,
        toolGrants: row.tool_grants,
      });
      count++;
    }
    return count;
  } catch {
    return 0;
  }
}