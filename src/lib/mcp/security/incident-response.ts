// src/lib/mcp/security/incident-response.ts
// Incident response framework for the external MCP gateway — Phase 8.
//
// Controlled incident-response mechanism: detect → classify → contain →
// preserve evidence → notify → recover. Containment is NARROWEST:
//   - suspend a CLIENT (reversible), not a user's whole account;
//   - revoke a CLIENT's external authorization (final), not every token;
//   - the global kill switch disables ALL external MCP access while leaving
//     the internal floating agent unaffected.
//
// The kill switch is INDEPENDENT of the external tool registry: engaging it
// does not unregister tools (a compromised gateway cannot disable its own
// controls through the tool surface — enforcement lives at the gateway /
// pipeline layer, which reads isExternalMcpDisabled() on every request).
//
// Every action is recorded in an incident log with server timestamps and the
// acting principal. Revocations are final; suspensions and restorations are
// reversible only through explicit incident review.

import { randomUUID } from "node:crypto";
import {
  setExternalMcpDisabled,
  isExternalMcpDisabled,
  suspendExternalClient,
  revokeExternalClient,
  reactivateExternalClient,
  getExternalClient,
} from "./client-registry";
import { isDeniedExternalToolName } from "../external-read-only-registry";
import { recordMcpRevocation } from "./telemetry";

// ── Types ────────────────────────────────────────────────────────────────────

export type IncidentAction =
  | "engage_kill_switch"
  | "disengage_kill_switch"
  | "suspend_client"
  | "revoke_client"
  | "restore_client"
  | "preserve_evidence";

export interface IncidentLogEntry {
  id: string;
  incidentId: string;
  action: IncidentAction;
  targetClientId: string | null;
  reason: string;
  actedBy: string;
  timestamp: string;
  metadata: Record<string, unknown>;
}

export interface KillSwitchState {
  disabled: boolean;
  disabledAt: string | null;
  reason: string | null;
  actedBy: string | null;
  incidentId: string | null;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
}

// ── State ────────────────────────────────────────────────────────────────────

const incidentLog: IncidentLogEntry[] = [];

let killSwitch: KillSwitchState = {
  disabled: false,
  disabledAt: null,
  reason: null,
  actedBy: null,
  incidentId: null,
  resolvedAt: null,
  resolvedBy: null,
  resolution: null,
};

function logEntry(
  incidentId: string,
  action: IncidentAction,
  targetClientId: string | null,
  reason: string,
  actedBy: string,
  metadata: Record<string, unknown> = {},
): IncidentLogEntry {
  const entry: IncidentLogEntry = {
    id: randomUUID(),
    incidentId,
    action,
    targetClientId,
    reason,
    actedBy,
    timestamp: new Date().toISOString(),
    metadata,
  };
  incidentLog.push(entry);
  return entry;
}

// ── Kill switch ──────────────────────────────────────────────────────────────

export function engageKillSwitch(input: {
  reason: string;
  actedBy: string;
  incidentId: string;
}): void {
  setExternalMcpDisabled(true, input.reason, input.actedBy);
  killSwitch = {
    disabled: true,
    disabledAt: new Date().toISOString(),
    reason: input.reason,
    actedBy: input.actedBy,
    incidentId: input.incidentId,
    resolvedAt: null,
    resolvedBy: null,
    resolution: null,
  };
  logEntry(input.incidentId, "engage_kill_switch", null, input.reason, input.actedBy);
}

export function disengageKillSwitch(input: {
  resolvedBy: string;
  resolution: string;
}): void {
  setExternalMcpDisabled(false, input.resolution, input.resolvedBy);
  killSwitch = {
    ...killSwitch,
    disabled: false,
    resolvedAt: new Date().toISOString(),
    resolvedBy: input.resolvedBy,
    resolution: input.resolution,
  };
  logEntry(
    killSwitch.incidentId ?? "unknown",
    "disengage_kill_switch",
    null,
    input.resolution,
    input.resolvedBy,
  );
}

export function getKillSwitchState(): KillSwitchState {
  return { ...killSwitch };
}

// ── Client containment (narrowest scope) ────────────────────────────────────

export async function suspendClientForIncident(
  clientId: string,
  incidentId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const client = await getExternalClient(clientId);
  if (!client) throw new Error(`Unknown client: ${clientId}`);
  await suspendExternalClient(clientId, reason, actedBy);
  logEntry(incidentId, "suspend_client", clientId, reason, actedBy);
}

export async function revokeClientForIncident(
  clientId: string,
  incidentId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const client = await getExternalClient(clientId);
  if (!client) throw new Error(`Unknown client: ${clientId}`);
  await revokeExternalClient(clientId, reason, actedBy);
  recordMcpRevocation({ scope: "client" });
  logEntry(incidentId, "revoke_client", clientId, reason, actedBy);
}

export async function restoreClientAfterIncident(
  clientId: string,
  incidentId: string,
  reason: string,
  actedBy: string,
): Promise<void> {
  const client = await getExternalClient(clientId);
  if (!client) throw new Error(`Unknown client: ${clientId}`);
  if (client.status === "revoked") {
    throw new Error(`Client ${clientId} is revoked; revocations are final`);
  }
  await reactivateExternalClient(clientId, reason, actedBy);
  logEntry(incidentId, "restore_client", clientId, reason, actedBy);
}

// ── Evidence preservation ────────────────────────────────────────────────────

export async function preserveEvidence(input: {
  incidentId: string;
  evidenceType: string;
  description: string;
  preservedBy: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  logEntry(
    input.incidentId,
    "preserve_evidence",
    null,
    input.description,
    input.preservedBy,
    { evidenceType: input.evidenceType, ...(input.metadata ?? {}) },
  );
}

// ── Read-only boundary (always enforced) ────────────────────────────────────

/**
 * True when a tool name is classified as a write/mutation and must be denied
 * at the external boundary regardless of kill-switch state. This is the
 * read-only guarantee: even with external MCP fully enabled, write attempts
 * are denied.
 */
export function isExternalWriteAttemptDenied(toolName: string): boolean {
  return isDeniedExternalToolName(toolName);
}

// ── Queries ──────────────────────────────────────────────────────────────────

export function getIncidentLog(): IncidentLogEntry[] {
  return [...incidentLog];
}

export function resetIncidentResponseForTests(): void {
  incidentLog.length = 0;
  killSwitch = {
    disabled: false,
    disabledAt: null,
    reason: null,
    actedBy: null,
    incidentId: null,
    resolvedAt: null,
    resolvedBy: null,
    resolution: null,
  };
  setExternalMcpDisabled(false, "", "");
}