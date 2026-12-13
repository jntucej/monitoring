/**
 * tests/unit/role-import-wizards.test.ts — the 4 role import wizards + WORKER
 * mobile card conformance.
 *
 * The 4 role import wizards (Admin / Faculty-HOD-OIE / Hostel-Ops /
 * Student-Parent) are thin pages over the shared RoleImportWizard. The
 * WORKER 375px mobile card already exists in OpsShell (WorkerTaskStack).
 * This is a static conformance check (no DOM in the node test env):
 *   - the wizard component + 4 pages exist and reference the right group,
 *   - the student/parent wizard is gated to the family roles,
 *   - the WORKER mobile card (Start Task → Proof → PENDING_VERIFICATION)
 *     is present in OpsShell.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function src(rel: string): string {
  return readFileSync(resolve(ROOT, rel), "utf8");
}

describe("RoleImportWizard shared component", () => {
  it("exists and declares all 4 role groups", () => {
    const s = src("src/components/import-wizard/RoleImportWizard.tsx");
    for (const g of ["ADMIN", "FACULTY_HOD", "HOSTEL_OPS", "STUDENT_PARENT"]) {
      expect(s, `missing group ${g}`).toContain(g);
    }
  });

  it("reuses the real CSV two-phase validator", () => {
    const s = src("src/components/import-wizard/RoleImportWizard.tsx");
    expect(s).toContain("CsvBulkImporter");
    expect(s).toContain("/api/users/bulk/");
  });

  it("routes student/parent uploads to the PENDING-approval endpoint", () => {
    const s = src("src/components/import-wizard/RoleImportWizard.tsx");
    expect(s).toContain("/api/student/imports/validate");
    expect(s).toContain("PENDING approval");
  });
});

describe("the 4 role import wizard pages", () => {
  it("ADMIN wizard page gates to admin + sysadmin", () => {
    const s = src("src/app/(admin)/admin/imports/wizard/page.tsx");
    expect(s).toContain('allowedRoles={["admin", "sysadmin"]}');
    expect(s).toContain('group="ADMIN"');
  });

  it("FACULTY wizard page gates to faculty + hod + oie", () => {
    const s = src("src/app/faculty/imports/wizard/page.tsx");
    expect(s).toContain('group="FACULTY_HOD"');
    expect(s).toContain('"faculty", "hod", "oie"');
  });

  it("HOSTEL wizard page gates to the warden tier + admin", () => {
    const s = src("src/app/hostel/imports/wizard/page.tsx");
    expect(s).toContain('group="HOSTEL_OPS"');
    expect(s).toContain('"deputy_warden"');
  });

  it("FAMILY wizard page gates to the family roles", () => {
    const s = src("src/app/family/imports/wizard/page.tsx");
    expect(s).toContain('group="STUDENT_PARENT"');
    expect(s).toContain('"student", "parent"');
  });

  it("all 4 pages exist on disk", () => {
    for (const rel of [
      "src/app/(admin)/admin/imports/wizard/page.tsx",
      "src/app/faculty/imports/wizard/page.tsx",
      "src/app/hostel/imports/wizard/page.tsx",
      "src/app/family/imports/wizard/page.tsx",
    ]) {
      expect(existsSync(resolve(ROOT, rel)), `${rel} missing`).toBe(true);
    }
  });
});

describe("WORKER 375px mobile card (existing in OpsShell)", () => {
  it("WorkerTaskStack implements Start Task -> Mark Done + Proof", () => {
    const s = src("src/components/ops/OpsShell.tsx");
    expect(s).toContain("WorkerTaskStack");
    expect(s).toContain("Start Task");
    expect(s).toContain("SUBMIT_PROOF");
    expect(s).toContain("PENDING_VERIFICATION");
    expect(s).toContain("/api/ops/worker/task-action");
  });

  it("the WORKER role is routed to the mobile stack (no tables)", () => {
    const s = src("src/components/ops/OpsShell.tsx");
    // The comment documents the mobile-first intent; assert the role branch.
    expect(s).toMatch(/role === "WORKER".*WorkerTaskStack/s);
  });
});
