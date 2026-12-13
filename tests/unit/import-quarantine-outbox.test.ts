/**
 * tests/unit/import-quarantine-outbox.test.ts — per-row quarantine emission.
 *
 * The student import commit route (POST /api/admin/imports/students/commit)
 * already quarantines bad rows without rolling back the batch. This test
 * verifies the closed-loop hardening: every quarantine path now also emits
 * a per-row IMPORT_QUARANTINED outbox event so the relay + audit trail can
 * trace exactly which row failed, not just the batch-level count.
 *
 * The route is hard to unit-test in isolation (it does many tx.query calls),
 * so this is a static conformance check on the source: every quarantine path
 * (MISSING_EMAIL, DUPLICATE_USER, AUTO_GROUP_FAILED, ROW_COMMIT_FAILED) must
 * emit an IMPORT_QUARANTINED outbox insert, and the batch-level payload must
 * carry the `quarantined` count.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const ROUTE = resolve(
  ROOT,
  "src/app/api/admin/imports/students/commit/route.ts"
);

describe("import commit per-row quarantine outbox", () => {
  const src = readFileSync(ROUTE, "utf8");

  it("the route exists", () => {
    expect(existsSync(ROUTE)).toBe(true);
  });

  it("emits IMPORT_QUARANTINED on the MISSING_EMAIL path", () => {
    const idx = src.indexOf("code: \"MISSING_EMAIL\"");
    expect(idx).toBeGreaterThan(-1);
    // After the MISSING_EMAIL error push, an outbox insert must follow.
    const slice = src.slice(idx, idx + 600);
    expect(slice).toMatch(/IMPORT_QUARANTINED/);
    expect(slice).toMatch(/INSERT INTO public\.domain_outbox/);
  });

  it("emits IMPORT_QUARANTINED on the DUPLICATE_USER path", () => {
    const idx = src.indexOf("summary.skipped_duplicate++");
    expect(idx).toBeGreaterThan(-1);
    const slice = src.slice(idx, idx + 700);
    expect(slice).toMatch(/IMPORT_QUARANTINED/);
    expect(slice).toMatch(/DUPLICATE_USER/);
  });

  it("emits IMPORT_QUARANTINED on the AUTO_GROUP_FAILED path", () => {
    const idx = src.indexOf("code: \"AUTO_GROUP_FAILED\"");
    expect(idx).toBeGreaterThan(-1);
    const slice = src.slice(idx, idx + 700);
    expect(slice).toMatch(/IMPORT_QUARANTINED/);
  });

  it("emits IMPORT_QUARANTINED on the ROW_COMMIT_FAILED path", () => {
    const idx = src.indexOf("code: \"ROW_COMMIT_FAILED\", message: msg");
    expect(idx).toBeGreaterThan(-1);
    const slice = src.slice(idx, idx + 700);
    expect(slice).toMatch(/IMPORT_QUARANTINED/);
  });

  it("the batch-level outbox payload carries the quarantined count", () => {
    expect(src).toMatch(/quarantined:\s*summary\.errors\.length/);
  });

  it("the batch-level event type is still STUDENT_IMPORT_COMMITTED", () => {
    expect(src).toMatch(/STUDENT_IMPORT_COMMITTED/);
  });
});
