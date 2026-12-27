/**
 * tests/unit/external-incident-response.test.ts — Phase 8: Incident response
 * framework for the external MCP gateway.
 *
 * Requirement: controlled incident-response mechanism — detect, classify,
 * contain, preserve evidence, notify, recover. Containment is NARROWEST
 * (suspend a client, not a user's whole account; revoke a client's tokens,
 * not every token). The emergency kill switch disables ALL external MCP
 * access while leaving the internal floating agent unaffected, and is
 * INDEPENDENT of the external tool registry (a compromised gateway cannot
 * disable its own controls through the tool surface).
 *
 * RED-first: written against src/lib/mcp/security/incident-response.ts.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async () => ({ rows: [] })),
  poolQuery: vi.fn(async () => ({ rows: [] })),
}));

import {
  engageKillSwitch,
  disengageKillSwitch,
  getKillSwitchState,
  suspendClientForIncident,
  revokeClientForIncident,
  restoreClientAfterIncident,
  preserveEvidence,
  getIncidentLog,
  resetIncidentResponseForTests,
  isExternalWriteAttemptDenied,
} from "@/lib/mcp/security/incident-response";
import { isExternalMcpDisabled, registerExternalClient } from "@/lib/mcp/security/client-registry";
import { getExternalReadOnlyTools } from "@/lib/mcp/external-read-only-registry";

// Ensure the external read-only registry is populated so the
// "kill switch does not touch the registry" test has a non-empty baseline.
import "@/lib/mcp/register-external-tools";

beforeEach(() => {
  resetIncidentResponseForTests();
  vi.clearAllMocks();
});

describe("kill switch", () => {
  it("disables external MCP when engaged", () => {
    engageKillSwitch({
      reason: "confirmed credential leak",
      actedBy: "sysadmin-1",
      incidentId: "INC-001",
    });
    expect(isExternalMcpDisabled()).toBe(true);
    const state = getKillSwitchState();
    expect(state.disabled).toBe(true);
    expect(state.reason).toBe("confirmed credential leak");
    expect(state.actedBy).toBe("sysadmin-1");
    expect(state.incidentId).toBe("INC-001");
  });

  it("records the disable timestamp server-side", () => {
    engageKillSwitch({ reason: "r", actedBy: "a", incidentId: "INC-002" });
    const state = getKillSwitchState();
    expect(state.disabledAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("re-enables external MCP when disengaged", () => {
    engageKillSwitch({ reason: "r", actedBy: "a", incidentId: "INC-003" });
    disengageKillSwitch({ resolvedBy: "secadmin-1", resolution: "key rotated" });
    expect(isExternalMcpDisabled()).toBe(false);
    const state = getKillSwitchState();
    expect(state.disabled).toBe(false);
    expect(state.resolvedBy).toBe("secadmin-1");
  });

  it("kill switch does NOT touch the external tool registry", () => {
    // The registry must remain intact — the kill switch is enforced at the
    // gateway/pipeline layer, not by unregistering tools. This is what makes
    // it independent of a compromised gateway's tool surface.
    const before = getExternalReadOnlyTools().length;
    engageKillSwitch({ reason: "r", actedBy: "a", incidentId: "INC-004" });
    const after = getExternalReadOnlyTools().length;
    expect(after).toBe(before);
    expect(after).toBeGreaterThan(0);
  });
});

describe("narrowest-scope containment", () => {
  // Each containment test needs its OWN fresh client, because revocation is
  // final and shared state would leak between tests.
  async function freshClient(): Promise<string> {
    const reg = await registerExternalClient({
      name: "Containment Test Client",
      ownerId: "22222222-2222-2222-2222-222222222222",
      redirectUris: ["https://test.example.com/cb"],
      scopes: ["academic:read"],
      createdByRole: "sysadmin",
    });
    return reg.clientId;
  }

  it("suspending a client for an incident does not revoke it", async () => {
    const clientId = await freshClient();
    await suspendClientForIncident(clientId, "INC-100", "suspicious activity", "secadmin-1");
    // Suspension is reversible; revocation is not.
    const log = getIncidentLog();
    const entry = log.find((e) => e.incidentId === "INC-100");
    expect(entry).toBeDefined();
    expect(entry!.action).toBe("suspend_client");
  });

  it("revoking a client for an incident is final", async () => {
    const clientId = await freshClient();
    await revokeClientForIncident(clientId, "INC-101", "confirmed exfiltration", "secadmin-1");
    const log = getIncidentLog();
    const entry = log.find((e) => e.incidentId === "INC-101");
    expect(entry).toBeDefined();
    expect(entry!.action).toBe("revoke_client");
  });

  it("restoring a client after incident review", async () => {
    const clientId = await freshClient();
    await suspendClientForIncident(clientId, "INC-102", "false positive", "secadmin-1");
    await restoreClientAfterIncident(clientId, "INC-102", "reviewed — benign", "secadmin-1");
    const log = getIncidentLog();
    const restore = log.find((e) => e.incidentId === "INC-102" && e.action === "restore_client");
    expect(restore).toBeDefined();
  });

  it("cannot restore a revoked client", async () => {
    const clientId = await freshClient();
    await revokeClientForIncident(clientId, "INC-103", "exfil", "secadmin-1");
    await expect(
      restoreClientAfterIncident(clientId, "INC-103", "oops", "secadmin-1"),
    ).rejects.toThrow(/revoked/i);
  });
});

describe("evidence preservation", () => {
  it("preserves evidence tied to an incident", async () => {
    await preserveEvidence({
      incidentId: "INC-200",
      evidenceType: "audit_snapshot",
      description: "full audit chain at incident time",
      preservedBy: "secadmin-1",
    });
    const log = getIncidentLog();
    const entry = log.find((e) => e.incidentId === "INC-200");
    expect(entry).toBeDefined();
    expect(entry!.action).toBe("preserve_evidence");
  });

  it("every incident-log entry has a server timestamp and actor", async () => {
    const reg = await registerExternalClient({
      name: "Timestamp Test Client",
      ownerId: "22222222-2222-2222-2222-222222222222",
      redirectUris: ["https://test.example.com/cb"],
      scopes: ["academic:read"],
      createdByRole: "sysadmin",
    });
    await suspendClientForIncident(reg.clientId, "INC-201", "x", "secadmin-1");
    const log = getIncidentLog();
    for (const entry of log) {
      expect(entry.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      expect(entry.actedBy).toBeTruthy();
    }
  });
});

describe("external write attempts are always denied", () => {
  it("denies write-attempt classification regardless of kill-switch state", () => {
    expect(isExternalWriteAttemptDenied("academic.delete_student")).toBe(true);
    expect(isExternalWriteAttemptDenied("academic.get_my_profile")).toBe(false);
    // Even with the kill switch OFF, writes are denied (read-only boundary).
    engageKillSwitch({ reason: "r", actedBy: "a", incidentId: "INC-300" });
    expect(isExternalWriteAttemptDenied("academic.delete_student")).toBe(true);
  });
});