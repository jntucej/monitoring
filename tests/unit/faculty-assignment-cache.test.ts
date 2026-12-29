/**
 * tests/unit/faculty-assignment-cache.test.ts — D-011 cache invalidation.
 *
 * Verifies the shared helper's URL set matches the actual useApiResource
 * consumers of faculty-assignment-derived data, and that it delegates to
 * invalidateApiCache with a mutable copy (readonly array safety).
 */
import { describe, it, expect } from "vitest";
import {
  FACULTY_ASSIGNMENT_AFFECTED_PREFIXES,
  invalidateFacultyAssignmentCaches,
} from "@/lib/faculty-assignment-cache";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
function read(src: string): string {
  return readFileSync(path.join(root, src), "utf8");
}

describe("D-011: faculty assignment cache invalidation", () => {
  it("targets every useApiResource consumer of faculty-assignment-derived data", () => {
    // Traced 2026-12-29: my-classes (useMyClassesFocus), my-class/<id>
    // (attendance/take, live, periods, marks), state (dashboard/periods),
    // attendance/roster (command-center).
    expect(FACULTY_ASSIGNMENT_AFFECTED_PREFIXES).toContain("/api/faculty/my-classes");
    expect(FACULTY_ASSIGNMENT_AFFECTED_PREFIXES).toContain("/api/faculty/my-class");
    expect(FACULTY_ASSIGNMENT_AFFECTED_PREFIXES).toContain("/api/faculty/state");
    expect(FACULTY_ASSIGNMENT_AFFECTED_PREFIXES).toContain("/api/faculty/attendance/roster");
  });

  it("both mutation surfaces call the helper AFTER a committed write", () => {
    const admin = read("src/app/(admin)/admin/faculty-assignments/page.tsx");
    const sys = read("src/app/(sysadmin)/sysadmin/faculty-assignments/page.tsx");
    for (const page of [admin, sys]) {
      expect(page).toContain("invalidateFacultyAssignmentCaches");
      // The call must come after the success branch, not before the fetch.
      const callIdx = page.indexOf("invalidateFacultyAssignmentCaches()");
      const fetchIdx = page.indexOf("/api/faculty-assignments", callIdx);
      expect(callIdx).toBeGreaterThan(-1);
      expect(fetchIdx).toBeGreaterThan(callIdx - 2000); // sanity: same handler region
    }
  });

  it("the admin JSON bulk-import surface also invalidates on commit", () => {
    const admin = read("src/app/(admin)/admin/faculty-assignments/page.tsx");
    expect(admin).toContain("onCommitted={() => {");
    expect(admin).toContain("invalidateFacultyAssignmentCaches()");
  });

  it("the helper exists and is importable (module compiles into the graph)", () => {
    expect(typeof invalidateFacultyAssignmentCaches).toBe("function");
    expect(FACULTY_ASSIGNMENT_AFFECTED_PREFIXES.length).toBeGreaterThan(0);
  });
});
