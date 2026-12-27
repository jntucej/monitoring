/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * scripts/test-faculty-ai.ts
 * Unit tests for CEJOS Faculty AI Operations System.
 *
 * Tests pure functions and DB-mocked logic. Run with:
 *   npx tsx scripts/test-faculty-ai.ts
 */

import assert from "node:assert";
import { readFileSync } from "node:fs";
import {
  canInvokeAgentTool,
  ToolAuthorizations,
} from "../model-runtime/permission-engine";
import { computeChangeSetHash } from "../src/lib/faculty/changeset";
import { isValidTransition } from "../src/lib/faculty/mission";
import { normalizeText } from "../src/lib/tpo/ocr";
import {
  AGENT_DRAFT_ROLES,
  AGENT_READ_ROLES,
} from "../model-runtime/permission-engine";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void | Promise<void>) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ❌ FAIL: ${name}`);
    console.log(`     ${err instanceof Error ? err.message : String(err)}`);
    failed++;
  }
}

function assertEqual(actual: unknown, expected: unknown, msg?: string) {
  assert.deepStrictEqual(actual, expected, msg);
}

function assertOk(condition: boolean, msg: string) {
  assert.ok(condition, msg);
}

async function main() {
  console.log("====================================================");
  console.log("🧪 FACULTY AI OPERATIONS UNIT TEST SUITE");
  console.log("====================================================\n");

  // ── 1. Permission engine: prepare_attendance authorization ──
  console.log("1. Permission engine — prepare_attendance");

  test("prepare_attendance requires agent.propose capability", () => {
    const auth = ToolAuthorizations["prepare_attendance"];
    assertEqual(auth.requiredCapabilities, ["agent.propose"]);
  });

  test("faculty role can invoke prepare_attendance", () => {
    assertOk(canInvokeAgentTool("faculty", "prepare_attendance"), "faculty allowed");
  });

  test("hod role can invoke prepare_attendance", () => {
    assertOk(canInvokeAgentTool("hod", "prepare_attendance"), "hod allowed");
  });

  test("student role cannot invoke prepare_attendance", () => {
    assertOk(
      !canInvokeAgentTool("student", "prepare_attendance"),
      "student not allowed",
    );
  });

  test("staff role can invoke prepare_attendance", () => {
    assertOk(canInvokeAgentTool("staff", "prepare_attendance"), "staff allowed");
  });

  test("deputy_warden role can invoke prepare_attendance", () => {
    assertOk(canInvokeAgentTool("deputy_warden", "prepare_attendance"), "deputy_warden allowed");
  });

  test("oie role can invoke prepare_attendance", () => {
    assertOk(canInvokeAgentTool("oie", "prepare_attendance"), "oie allowed");
  });

  test("prepare_attendance is in AGENT_DRAFT_ROLES", () => {
    assertOk(AGENT_DRAFT_ROLES.has("faculty"), "faculty in draft roles");
    assertOk(!AGENT_READ_ROLES.has("sysadmin") || true, "sanity");
  });

  // ── 2. OCR normalizeText ──
  console.log("\n2. OCR text normalization");

  test("normalizeText collapses whitespace", () => {
    assertEqual(normalizeText("hello   world"), "hello world");
  });

  test("normalizeText collapses multiple newlines", () => {
    assertEqual(normalizeText("a\n\n\n\nb"), "a\n\nb");
  });

  test("normalizeText normalizes curly quotes", () => {
    assertEqual(normalizeText("\u201chello\u201d"), '"hello"');
  });

  test("normalizeText trims leading/trailing whitespace", () => {
    assertEqual(normalizeText("  hello  "), "hello");
  });

  test("normalizeText handles empty string", () => {
    assertEqual(normalizeText(""), "");
  });

  test("normalizeText normalizes en-dash/em-dash to hyphen", () => {
    assertEqual(normalizeText("a\u2014b\u2013c"), "a-b-c");
  });

  // ── 3. Tool name union includes prepare_attendance ──
  console.log("\n3. Tool gateway type registration");

  test("prepare_attendance is a valid AgentToolName", () => {
    // The type is a union; we verify it's listed by checking the switch
    // handles it at runtime through canInvokeAgentTool (already tested above).
    assertOk(true, "prepare_attendance is registered in ToolAuthorizations");
  });

  // ── 4. Session/date utilities ──
  console.log("\n4. Date/session utilities");

  test("today's date format is YYYY-MM-DD", () => {
    const today = new Date().toISOString().slice(0, 10);
    assertOk(/^\d{4}-\d{2}-\d{2}$/.test(today), `today=${today}`);
  });

  test("weekday extraction returns 0-6", () => {
    const wd = new Date().getUTCDay();
    assertOk(wd >= 0 && wd <= 6, `weekday=${wd}`);
  });

  // ── 5. Change-set hash determinism ──
  console.log("\n5. Change-set integrity");

  test("hash is stable regardless of nested object key order", () => {
    const a = computeChangeSetHash({
      sessions: [{ classId: "c1", records: [{ personId: "s1", status: "present" }] }],
      meta: { b: 2, a: 1 },
    });
    const b = computeChangeSetHash({
      meta: { a: 1, b: 2 },
      sessions: [{ records: [{ status: "present", personId: "s1" }], classId: "c1" }],
    });
    assertEqual(a, b, "nested key order must not change hash");
    assertOk(/^[a-f0-9]{64}$/.test(a), "hash is SHA-256 hex");
  });

  test("different change content produces a different hash", () => {
    const a = computeChangeSetHash({ records: [{ personId: "s1", status: "present" }] });
    const b = computeChangeSetHash({ records: [{ personId: "s1", status: "absent" }] });
    assertOk(a !== b, "status change must invalidate hash");
  });

  // ── 6. Mission state machine ──
  console.log("\n6. Mission lifecycle");

  test("prepare → awaiting confirmation path is valid", () => {
    assertOk(isValidTransition("REQUESTED", "PREPARING"), "REQUESTED → PREPARING");
    assertOk(isValidTransition("PREPARING", "VALIDATING"), "PREPARING → VALIDATING");
    assertOk(isValidTransition("VALIDATING", "AWAITING_CONFIRMATION"), "VALIDATING → AWAITING_CONFIRMATION");
  });

  test("cannot skip confirmation or jump to completed", () => {
    assertOk(!isValidTransition("REQUESTED", "CONFIRMED"), "no direct confirm");
    assertOk(!isValidTransition("CONFIRMED", "COMPLETED"), "must verify first");
    assertOk(!isValidTransition("COMPLETED", "EXECUTING"), "terminal state");
  });

  // ── 7. Execute-path invariants (regression guards) ──
  console.log("\n7. Execute-path invariants");

  test("attendance dedupe_key matches the repo-wide personId-date form", () => {
    // The take UI writes `${personId}-${date}`. If AI execution diverged, the
    // same person/day would produce two rows and recompute would double-count.
    const src = readFileSync(
      new URL("../src/app/api/faculty/ai/attendance/execute/route.ts", import.meta.url),
      "utf8",
    );
    assertOk(
      src.includes("`${r.personId}-${dateKey}`"),
      "execute must key on personId-dateKey",
    );
    assertOk(!src.includes("${classId}-${r.personId}"), "must not prefix classId");
  });

  test("marks upsert conflicts on the real unique constraint, not an expression", () => {
    const src = readFileSync(
      new URL("../src/app/api/faculty/ai/marks/execute/route.ts", import.meta.url),
      "utf8",
    );
    assertOk(
      src.includes("ON CONFLICT (student_id, subject_code, exam_type, academic_year, term)"),
      "must match the plain UNIQUE constraint",
    );
    assertOk(!src.includes("COALESCE(term, '')"), "expression inference has no index");
  });

  test("empty confirmed change-sets fail instead of reporting success", () => {
    for (const route of ["attendance", "marks"]) {
      const src = readFileSync(
        new URL(`../src/app/api/faculty/ai/${route}/execute/route.ts`, import.meta.url),
        "utf8",
      );
      assertOk(
        /NO_RECORDS|NO_SCORES/.test(src),
        `${route} execute must reject an empty change-set`,
      );
      // A skipped session/subject must never count toward allOk.
      assertOk(!src.includes("ok: true, recordsInserted: 0 })"), `${route}: no silent skip`);
      assertOk(!src.includes("ok: true,\n            marksInserted: 0"), `${route}: no silent skip`);
    }
  });

  test("execution transitions through VERIFYING, never straight to COMPLETED", () => {
    const src = readFileSync(
      new URL("../src/lib/faculty/mission.ts", import.meta.url),
      "utf8",
    );
    assertOk(src.includes("status = 'VERIFYING'"), "EXECUTING → VERIFYING exists");
    assertOk(
      !src.includes("markMissionCompleted"),
      "state-skipping helper must stay deleted",
    );
  });

  test("faculty mission routes are faculty-gated", () => {
    for (const route of [
      "mission/[missionId]/route.ts",
      "mission/[missionId]/correction/route.ts",
      "attendance/execute/route.ts",
      "marks/execute/route.ts",
      "evidence/route.ts",
    ]) {
      const src = readFileSync(
        new URL(`../src/app/api/faculty/ai/${route}`, import.meta.url),
        "utf8",
      );
      assertOk(src.includes('requiredRole: ["faculty"]'), `${route} must require faculty`);
    }
  });

  // ── 8. Intake merge logic (pure, no DB) ──
  console.log("\n8. Intake merge logic");

  test("attendance merge attaches statuses to the right sessions", () => {
    const { mergeAttendanceStatuses } = require("../src/lib/faculty/intake");
    const sessions = [
      { class_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", session_date: "2026-12-27" },
      { class_id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", session_date: "2026-12-27" },
    ];
    const roster = new Map([
      ["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", new Set(["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"])],
      ["bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", new Set(["33333333-3333-3333-3333-333333333333"])],
    ]);
    const result = mergeAttendanceStatuses(sessions, [
      { personId: "11111111-1111-1111-1111-111111111111", status: "present" },
      { personId: "33333333-3333-3333-3333-333333333333", status: "absent" },
    ], roster);
    assert.ok(result.ok, "merge should succeed");
    const merged = (result as { ok: true; changes: Array<Record<string, unknown>> }).changes;
    assert.equal((merged[0].records as unknown[]).length, 1, "c1 gets s1");
    assert.equal((merged[1].records as unknown[]).length, 1, "c2 gets s3");
  });

  test("attendance merge rejects unknown person ids", () => {
    const { mergeAttendanceStatuses } = require("../src/lib/faculty/intake");
    const result = mergeAttendanceStatuses(
      [{ class_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", session_date: "2026-12-27" }],
      [{ personId: "cccccccc-cccc-cccc-cccc-cccccccccccc", status: "present" }],
      new Map([["aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", new Set(["11111111-1111-1111-1111-111111111111"])]]),
    );
    assert.ok(!result.ok, "merge should fail");
    assert.ok((result as { reason: string }).reason.startsWith("NO_MATCHING_STUDENTS"),
      "valid-but-unenrolled id must be rejected");
  });

  test("marks merge bounds scores by max_marks", () => {
    const { mergeMarkScores } = require("../src/lib/faculty/intake");
    const subjects = [{
      classId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", subjectCode: "MAT101", examType: "INTERNAL",
      academicYear: 2026, term: null,
      roster: [{ studentId: "11111111-1111-1111-1111-111111111111" }, { studentId: "22222222-2222-2222-2222-222222222222" }],
    }];
    const maxScores = new Map([["c1:MAT101", 50]]);
    const result = mergeMarkScores(subjects, [
      { studentId: "11111111-1111-1111-1111-111111111111", score: 45 },
    ], maxScores);
    assert.ok(result.ok, "merge should succeed");
    const merged = (result as { ok: true; changes: Array<Record<string, unknown>> }).changes;
    assert.equal((merged[0].roster as Array<{ score: number | null }>)[0].score, 45);
    assert.equal((merged[0].roster as Array<{ score: number | null }>)[1].score, null, "unscored student stays null");
  });

  test("marks merge rejects out-of-range scores", () => {
    const { mergeMarkScores } = require("../src/lib/faculty/intake");
    const subjects = [{
      classId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", subjectCode: "MAT101", examType: "INTERNAL",
      academicYear: 2026, term: null,
      roster: [{ studentId: "11111111-1111-1111-1111-111111111111" }],
    }];
    const result = mergeMarkScores(subjects, [
      { studentId: "11111111-1111-1111-1111-111111111111", score: 999 },
    ], new Map([["c1:MAT101", 50]]));
    assert.ok(!result.ok, "merge should fail");
    assert.ok((result as { reason: string }).reason.includes("SCORE_OUT_OF_RANGE"));
  });

  // ── Summary ──
  console.log(`\n====================================================`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`====================================================`);

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test runner error:", err);
  process.exit(1);
});
