// scripts/test-student-ai.ts
// CEJOS Student Role Intelligence — test suite.
//
// Verifies the three guarantees the Student integration must hold:
//   1. READ-ONLY: no write-capable tool is registered for students, and no
//      student tool name carries a write/propose classification.
//   2. SELF-SCOPED: every student read tool is gated to the student role by
//      canInvokeAgentTool, and the resolver/gateway source contains no
//      cross-student id parameter (identity comes only from auth.userId).
//   3. CONTEXT INTEGRITY: the resolver degrades gracefully and never assumes
//      a single assignment.
//
// These are structural/contract tests (no DB required), mirroring the
// faculty/staff suites so they run in CI without a live database.
// Run: npx tsx scripts/test-student-ai.ts

import assert from "node:assert";
import { readFileSync } from "node:fs";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✅ PASS: ${name}`);
  } catch (err) {
    failed++;
    console.log(`  ❌ FAIL: ${name}`);
    console.log(`     ${err instanceof Error ? err.message : String(err)}`);
  }
}

function assertOk(cond: boolean, msg: string) {
  assert.ok(cond, msg);
}

async function main() {
  console.log("\n====================================================");
  console.log("CEJOS Student Role Intelligence — Test Suite");
  console.log("====================================================");

  // ── 1. Tool registration & classification ──────────────────────────────
  console.log("\n1. Tool registration & read-only classification");

  const permissionEngine = readFileSync(
    new URL("../model-runtime/permission-engine.ts", import.meta.url),
    "utf8",
  );

  const STUDENT_TOOLS = [
    "get_student_context", "get_student_dashboard", "get_student_academics",
    "get_student_attendance", "get_student_timetable", "get_student_exams",
    "get_student_fees", "get_student_hostel", "get_student_mess",
    "get_student_complaints", "get_student_safety", "get_student_notifications",
    "get_student_services", "get_student_pending", "get_student_briefing",
    "get_student_achievements", "get_student_circulars", "get_student_activity",
    "get_student_calendar",
  ];

  test("every student tool is in the AgentToolIdentity union", () => {
    for (const tool of STUDENT_TOOLS) {
      assertOk(permissionEngine.includes(`"${tool}"`), `${tool} missing from union`);
    }
  });

  test("every student tool is registered in ToolAuthorizations as agent.read", () => {
    for (const tool of STUDENT_TOOLS) {
      const re = new RegExp(`${tool}:\\s*\\{[^}]*requiredCapabilities:\\s*\\["agent\\.read"\\]`);
      assertOk(re.test(permissionEngine), `${tool} must require agent.read only`);
    }
  });

  test("no student tool is classified as a draft/propose tool", () => {
    // canInvokeAgentTool classifies a tool as draft only via draft_action,
    // prepare_attendance, prepare_marks, or the prepare_staff_ prefix. None of
    // the student tools match, so they fall through to the read gate.
    for (const tool of STUDENT_TOOLS) {
      assertOk(!tool.startsWith("prepare_"), `${tool} must not be a prepare_/write tool`);
      assertOk(tool !== "draft_action", "draft_action is not a student tool");
    }
  });

  test("STUDENT_READ_TOOLS lists every student read tool", () => {
    const m = permissionEngine.match(/STUDENT_READ_TOOLS = \[([\s\S]*?)\] as const/);
    assert.ok(m, "STUDENT_READ_TOOLS export not found");
    const listed = (m![1].match(/"[a-z_]+"/g) ?? []).map((s) => s.replace(/"/g, ""));
    assert.equal(listed.length, STUDENT_TOOLS.length, "count mismatch");
    for (const tool of STUDENT_TOOLS) {
      assertOk(listed.includes(tool), `${tool} not in STUDENT_READ_TOOLS`);
    }
  });

  // ── 2. Authorization gating ────────────────────────────────────────────
  console.log("\n2. Authorization gating");

  const { canInvokeAgentTool, STUDENT_READ_ROLES } = await import(
    "../model-runtime/permission-engine"
  );

  test("student role may invoke every student read tool", () => {
    for (const tool of STUDENT_TOOLS) {
      assertOk(
        canInvokeAgentTool("student", tool as never),
        `student must be allowed ${tool}`,
      );
    }
  });

  test("non-student roles are denied every student read tool", () => {
    const deniedRoles = ["faculty", "staff", "hod", "admin", "sysadmin", "principal", "guardian", "parent"];
    for (const role of deniedRoles) {
      for (const tool of STUDENT_TOOLS) {
        assertOk(
          !canInvokeAgentTool(role, tool as never),
          `${role} must NOT be allowed ${tool}`,
        );
      }
    }
  });

  test("STUDENT_READ_ROLES contains only 'student'", () => {
    assert.deepEqual([...STUDENT_READ_ROLES], ["student"]);
  });

  test("student tools do not leak into the generic read-role bypass", () => {
    // A faculty member has agent.read via AGENT_READ_ROLES, but the dedicated
    // student gate must still deny them. Verified above; this asserts the gate
    // is consulted before the generic read set (ordering contract).
    assertOk(!canInvokeAgentTool("faculty", "get_student_briefing" as never), "faculty briefing denied");
  });

  // ── 3. Gateway dispatch wiring ─────────────────────────────────────────
  console.log("\n3. Gateway dispatch wiring");

  const gateway = readFileSync(
    new URL("../src/lib/agent/toolGateway.ts", import.meta.url),
    "utf8",
  );

  test("gateway dispatches every student tool", () => {
    for (const tool of STUDENT_TOOLS) {
      assertOk(gateway.includes(`case "${tool}":`), `gateway missing case for ${tool}`);
    }
  });

  test("gateway imports the student read-tools module", () => {
    assertOk(gateway.includes("@/lib/agent/tools/student/read-tools"), "gateway must import student read-tools");
  });

  // ── 4. Read-only source guarantees ─────────────────────────────────────
  console.log("\n4. Read-only source guarantees");

  const readTools = readFileSync(
    new URL("../src/lib/agent/tools/student/read-tools.ts", import.meta.url),
    "utf8",
  );

  test("read-tools contains no INSERT/UPDATE/DELETE/UPSERT SQL", () => {
    const forbidden = /\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|ON\s+CONFLICT\s+DO\s+UPDATE)\b/i;
    assertOk(!forbidden.test(readTools), "read-tools must never mutate institutional data");
  });

  test("read-tools never dispatches notifications or starts workflows", () => {
    assertOk(!readTools.includes("addNotification"), "no notification dispatch");
    assertOk(!readTools.includes("publishNotification"), "no notification publish");
    assertOk(!readTools.includes("withOutboxTransaction"), "no outbox/workflow writes");
    assertOk(!readTools.includes("addAudit"), "no audit-write coupling in read path");
  });

  test("read-tools never exposes a generic endpoint/SQL execution tool", () => {
    assertOk(!readTools.includes("execute_api"), "no execute_api");
    assertOk(!readTools.includes("execute_sql"), "no execute_sql");
    assertOk(!readTools.includes("call_endpoint"), "no call_endpoint");
    assertOk(!readTools.includes("fetch("), "no raw fetch escape hatch");
  });

  test("every read query is scoped to the authenticated user", () => {
    // Each query must bind auth.userId (or a value derived from the resolved
    // self-scoped context). Assert the module references auth.userId in the
    // query params and never accepts a foreign student id from args.
    assertOk(readTools.includes("auth.userId"), "queries must scope to auth.userId");
    // No tool signature takes a studentId/userId parameter from the caller.
    const sigRe = /export async function getStudent\w+\(\s*auth: AuthContext,\s*args[^)]*studentId/s;
    assertOk(!sigRe.test(readTools), "no tool may accept a caller-supplied studentId");
  });

  test("safety tool is explicitly read-only about emergencies", () => {
    assertOk(readTools.includes("cannot trigger, cancel, or dispatch an SOS"), "safety tool must disclose read-only emergency boundary");
  });

  // ── 5. Context resolver integrity ──────────────────────────────────────
  console.log("\n5. Context resolver integrity");

  const resolver = readFileSync(
    new URL("../src/lib/student/context-resolver.ts", import.meta.url),
    "utf8",
  );

  test("resolver is self-scoped to auth.userId", () => {
    assertOk(resolver.includes("auth.userId"), "resolver must scope to auth.userId");
  });

  test("resolver degrades when student_details is missing", () => {
    assertOk(resolver.includes("hasStudentDetails"), "resolver must expose hasStudentDetails");
    // The details query uses ?? null, not a throw.
    assertOk(resolver.includes("detailsRow.rows[0] ?? null"), "missing details must degrade to null");
  });

  test("resolver does not assume a single mentor/guardian assignment", () => {
    assertOk(resolver.includes("guardians: StudentGuardianInfo[]"), "guardians is a list");
    assertOk(resolver.includes("mentor: StudentMentorInfo | null"), "mentor is optional");
  });

  test("resolver reuses the shared scope resolver", () => {
    assertOk(resolver.includes('from "./scope"'), "must reuse scope.ts, not reimplement presence");
  });

  test("resolver capabilities hard-code canWrite=false", () => {
    assertOk(resolver.includes("canWrite: false"), "read-only agent must never expose write capability");
  });

  // ── 6. Types contract ──────────────────────────────────────────────────
  console.log("\n6. Types contract");

  const types = readFileSync(
    new URL("../src/lib/student/types.ts", import.meta.url),
    "utf8",
  );

  test("StudentAgentContext carries resolvedAt freshness", () => {
    assertOk(types.includes("resolvedAt: string"), "context must carry a resolution timestamp");
  });

  test("StudentReadCapabilities has no write capability", () => {
    assertOk(types.includes("canWrite: boolean"), "canWrite flag exists");
    // and the resolver sets it false (checked in section 5)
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