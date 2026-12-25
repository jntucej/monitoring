import { describe, it, expect } from "vitest";
import {
  resolveWorkspaces,
  resolveWorkspaceState,
  pickActive,
  resolve,
  isActiveAssignment,
  workspaceIdFor,
} from "@/lib/identity/workspace-resolver";

describe("workspace-resolver", () => {
  const now = new Date("2026-01-15T00:00:00Z");

  it("0 assignments → NO_ACCESS", () => {
    const r = resolve([], null, now);
    expect(r.state).toBe("NO_ACCESS");
    expect(r.workspaces).toHaveLength(0);
    expect(r.active).toBeNull();
  });

  it("1 assignment → SINGLE", () => {
    const r = resolve([{ role: "student", scope_type: "institution", scope_id: null, status: "active", valid_from: "2025-01-01", valid_until: null }], null, now);
    expect(r.state).toBe("SINGLE");
    expect(r.workspaces).toHaveLength(1);
  });

  it("N assignments → MULTIPLE", () => {
    const r = resolve([
      { role: "faculty", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
      { role: "hod", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
    ], null, now);
    expect(r.state).toBe("MULTIPLE");
  });

  it("faculty across departments collapses to one workspace", () => {
    const ws = resolveWorkspaces([
      { role: "faculty", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
      { role: "faculty", scope_type: "department", scope_id: "ECE", status: "active", valid_from: "2025-01-01", valid_until: null },
    ], now);
    expect(ws).toHaveLength(1);
    expect(ws[0].id).toBe("faculty");
  });

  it("HOD scoped per department → distinct workspaces", () => {
    const ws = resolveWorkspaces([
      { role: "hod", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
      { role: "hod", scope_type: "department", scope_id: "ECE", status: "active", valid_from: "2025-01-01", valid_until: null },
    ], now);
    expect(ws).toHaveLength(2);
  });

  it("future-dated assignment excluded", () => {
    expect(isActiveAssignment({ role: "student", scope_type: "institution", scope_id: null, status: "active", valid_from: "2027-01-01", valid_until: null }, now)).toBe(false);
  });

  it("expired assignment excluded", () => {
    expect(isActiveAssignment({ role: "student", scope_type: "institution", scope_id: null, status: "active", valid_from: "2025-01-01", valid_until: "2025-12-31" }, now)).toBe(false);
  });

  it("revoked assignment excluded", () => {
    expect(isActiveAssignment({ role: "student", scope_type: "institution", scope_id: null, status: "revoked", valid_from: "2025-01-01", valid_until: null }, now)).toBe(false);
  });

  it("preferred workspace validated server-side", () => {
    const r = resolve([
      { role: "faculty", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
      { role: "hod", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
    ], "faculty", now);
    expect(r.active?.id).toBe("faculty");
  });

  it("invalid preferred falls back", () => {
    const r = resolve([
      { role: "faculty", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
      { role: "hod", scope_type: "department", scope_id: "CSE", status: "active", valid_from: "2025-01-01", valid_until: null },
    ], "nonexistent", now);
    expect(r.active).not.toBeNull();
  });

  it("workspaceIdFor produces distinct ids for scoped leadership", () => {
    expect(workspaceIdFor("hod", "department", "CSE")).not.toBe(workspaceIdFor("hod", "department", "ECE"));
  });

  it("workspaceIdFor collapses faculty to one", () => {
    expect(workspaceIdFor("faculty", "department", "CSE")).toBe("faculty");
    expect(workspaceIdFor("faculty", "department", "ECE")).toBe("faculty");
  });
});
