import { describe, it, expect } from "vitest";
import { actionsFor, viewTierFor } from "@/lib/record-access";

const caller = (role: string) => ({ role, userId: "u-1" });

describe("record-access — view floors mirror BFF auth", () => {
  it("admin-only BFFs gate at admin tier", () => {
    for (const t of ["maintenance", "shift", "webhook", "department", "feature_flag", "integration"]) {
      expect(viewTierFor(t)).toBe(95);
    }
  });

  it("class / incident / pass floors match their read endpoints", () => {
    expect(viewTierFor("class")).toBe(45);
    expect(viewTierFor("incident")).toBe(65);
    expect(viewTierFor("pass")).toBe(10);
  });
});

describe("record-access — actions only offer what the API accepts", () => {
  it("collection DELETEs carry ?id=:id", () => {
    const labels = (t: string, r: Record<string, unknown> = {}) =>
      actionsFor(t, r, caller("admin"));
    expect(labels("maintenance").find((a) => a.label === "Delete window")?.endpoint)
      .toBe("/api/admin/maintenance?id=:id");
    expect(labels("webhook").find((a) => a.label === "Delete")?.endpoint)
      .toBe("/api/admin/webhooks?id=:id");
    expect(labels("shift").find((a) => a.label === "Delete shift")?.endpoint)
      .toBe("/api/admin/shifts?id=:id");
    expect(labels("department").find((a) => a.label === "Delete department")?.endpoint)
      .toBe("/api/admin/departments?id=:id");
  });

  it("shift actions are admin-only and no blind create is offered", () => {
    expect(actionsFor("shift", {}, caller("caretaker"))).toHaveLength(0);
    const shift = actionsFor("shift", {}, caller("admin"));
    expect(shift.map((a) => a.label)).toEqual(["Disable shift", "Delete shift"]);
  });

  it("feature flag toggle depends on the record's current state", () => {
    const on = actionsFor("feature_flag", { enabled: true }, caller("admin"));
    expect(on.map((a) => a.label)).toEqual(["Disable flag"]);
    const off = actionsFor("feature_flag", { enabled: false }, caller("admin"));
    expect(off.map((a) => a.label)).toEqual(["Enable flag"]);
  });

  it("class activate/deactivate sends camelCase isActive and is HOD/admin only", () => {
    const admin = actionsFor("class", {}, caller("admin"));
    expect(admin.find((a) => a.label === "Deactivate")?.body).toEqual({ isActive: false });
    expect(admin.find((a) => a.label === "Activate")?.body).toEqual({ isActive: true });
    expect(actionsFor("class", {}, caller("faculty"))).toHaveLength(0);
    expect(actionsFor("class", {}, caller("hod")).length).toBeGreaterThan(0);
  });

  it("incident is view-only (no wrong-resource resolve button)", () => {
    expect(actionsFor("incident", {}, caller("principal"))).toHaveLength(0);
  });

  it("integration test posts to the real test endpoint", () => {
    const test = actionsFor("integration", {}, caller("admin")).find(
      (a) => a.label === "Test connection",
    );
    expect(test?.endpoint).toBe("/api/integrations/test");
  });
});
