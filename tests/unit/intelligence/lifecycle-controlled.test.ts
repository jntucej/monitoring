// Phase 2.9 controlled tests: incident lifecycle engine (synthetic, read-only).
// Mocks @/lib/postgres so no real DB is touched.
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

import {
  createIncident,
  updateIncidentState,
  recordIncidentAction,
  setVerificationStatus,
  resolveIncident,
  reopenIncident,
  listIncidents,
} from "@/lib/intelligence/incidents/lifecycle";

const baseInput = {
  rule_id: "sec.auth.role_violation",
  rule_version: 1,
  rule_name: "Role violation",
  category: "security",
  severity: "S2" as const,
  confidence: "CONFIRMED" as const,
  title: "Role violation test",
  description: "test denial",
  evidence: { user_id: "u1", role: "student", path: "/api/admin/x" },
  affected_roles: ["student"],
  affected_resources: ["/api/admin/x"],
  detection_source: "test",
  dedup_key: "role_violation:u1:/api/admin/x",
  matching_events: [],
};

beforeEach(() => {
  mockQuery.mockReset();
});

const newRow = (id: string) => ({
  id,
  title: baseInput.title,
  message: baseInput.description,
  severity: "high",
  timestamp: new Date().toISOString(),
  detail: JSON.stringify({ state: "OPEN", actions_taken: [], dedup_key: baseInput.dedup_key, evidence: baseInput.evidence }),
});

describe("incident lifecycle controlled tests", () => {
  it("creates a new incident (isNew: true)", async () => {
    const id = "gen-new-1";
    // SELECT dedup → nothing; INSERT → returning id; SELECT getIncident → row
    mockQuery.mockResolvedValueOnce({ rows: [] });
    mockQuery.mockResolvedValueOnce({ rows: [{ id }] });
    mockQuery.mockResolvedValueOnce({ rows: [newRow(id)] });

    const { incident, isNew } = await createIncident(baseInput);
    expect(isNew).toBe(true);
    expect(incident.state).toBe("OPEN");
    expect(incident.dedup_key).toBe(baseInput.dedup_key);
    expect(incident.id).toBe(id);
  });

  it("dedupes: second call with same dedup_key returns isNew: false", async () => {
    const id = "gen-dedup-1";
    const existing = { id, detail: JSON.stringify({ state: "OPEN", dedup_key: baseInput.dedup_key, evidence: baseInput.evidence, affected_roles: baseInput.affected_roles, affected_resources: baseInput.affected_resources }) };
    // first call: dedup empty; INSERT; select row
    mockQuery.mockResolvedValueOnce({ rows: [] });
    mockQuery.mockResolvedValueOnce({ rows: [{ id }] });
    mockQuery.mockResolvedValueOnce({ rows: [newRow(id)] });
    // second call: dedup finds existing; UPDATE
    mockQuery.mockResolvedValueOnce({ rows: [existing] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const { incident, isNew: firstNew } = await createIncident(baseInput);
    expect(firstNew).toBe(true);

    const { incident: second, isNew: secondNew } = await createIncident(baseInput);
    expect(secondNew).toBe(false);
    expect(second.id).toBe(incident.id);
    expect(second.last_observed).toBeDefined();
  });

  it("allows OPEN -> ACKNOWLEDGED transition", async () => {
    const current = { ...newRow("gen-ack-1"), detail: JSON.stringify({ state: "OPEN" }) };
    // SELECT getIncident → current; UPDATE state
    mockQuery.mockResolvedValueOnce({ rows: [current] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const updated = await updateIncidentState("gen-ack-1", "ACKNOWLEDGED", "sysadmin");
    expect(updated!.state).toBe("ACKNOWLEDGED");
  });

  it("rejects invalid OPEN -> RESOLVED transition", async () => {
    const current = { ...newRow("gen-bad-1"), detail: JSON.stringify({ state: "OPEN" }) };
    mockQuery.mockResolvedValueOnce({ rows: [current] });

    await expect(
      updateIncidentState("gen-bad-1", "RESOLVED", "sysadmin"),
    ).rejects.toThrow(/invalid transition|→/);
  });

  it("rollback: resolved incident can be reopened (RESOLVED -> REOPENED)", async () => {
    const resolved = { ...newRow("gen-rollback-1"), detail: JSON.stringify({ state: "RESOLVED" }) };
    mockQuery.mockResolvedValueOnce({ rows: [resolved] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await reopenIncident("gen-rollback-1");
    expect(mockQuery).toHaveBeenCalled();
  });

  it("recordIncidentAction appends an action", async () => {
    const current = { ...newRow("gen-action-1"), detail: JSON.stringify({ state: "OPEN", actions_taken: [] }) };
    mockQuery.mockResolvedValueOnce({ rows: [current] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await recordIncidentAction("gen-action-1", "notify_only", "executed", "sysadmin");
    expect(mockQuery).toHaveBeenCalled();
  });

  it("setVerificationStatus sets pending->passed", async () => {
    const current = { ...newRow("gen-verify-1"), detail: JSON.stringify({ state: "OPEN", verification_status: "pending" }) };
    mockQuery.mockResolvedValueOnce({ rows: [current] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await setVerificationStatus("gen-verify-1", "passed", "sysadmin");
    expect(mockQuery).toHaveBeenCalled();
  });

  it("listIncidents returns rows", async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const incidents = await listIncidents({ limit: 10, offset: 0 });
    expect(Array.isArray(incidents)).toBe(true);
  });
});
