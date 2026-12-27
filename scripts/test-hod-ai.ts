// scripts/test-hod-ai.ts
// CEJOS HOD Role Intelligence — test suite.
//
// Verifies the guarantees the HOD integration must hold:
//   1. READ-ONLY: no write-capable tool is registered for the HOD agent, and no
//      HOD tool name carries a write/propose classification.
//   2. DEPARTMENT ISOLATION: every HOD read tool is gated to HOD-context roles
//      by canInvokeAgentTool; the resolver + tools scope to the full chaired
//      department set and fail closed when scope is missing; no tool accepts a
//      caller-supplied department as proof of authorization.
//   3. CONTEXT INTEGRITY: the resolver handles multiple chaired departments and
//      degrades gracefully.
//
// These are structural/contract tests (no DB required), mirroring the
// student/faculty/staff suites so they run in CI without a live database.
// Run: npx tsx scripts/test-hod-ai.ts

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
  console.log("CEJOS HOD Role Intelligence — Test Suite");
  console.log("====================================================");

  // ── 1. Tool registration & read-only classification ──────────────────────
  console.log("\n1. Tool registration & read-only classification");

  const permissionEngine = readFileSync(
    new URL("../model-runtime/permission-engine.ts", import.meta.url),
    "utf8",
  );

  const HOD_TOOLS = [
    "get_hod_context", "get_hod_dashboard", "get_hod_faculty", "get_hod_contents",
    "get_hod_schedule", "get_hod_pulse", "get_hod_students", "get_hod_classes",
    "get_hod_approvals", "get_hod_academic_status", "get_hod_attendance_corrections",
    "get_hod_exam_reviews", "get_hod_flexible_classes", "get_hod_oie_bridge",
    "get_hod_responsibilities",
  ];

  test("every HOD tool is in the AgentToolIdentity union", () => {
    for (const tool of HOD_TOOLS) {
      assertOk(permissionEngine.includes(`"${tool}"`), `${tool} missing from union`);
    }
  });

  test("every HOD tool is registered in ToolAuthorizations as agent.read", () => {
    for (const tool of HOD_TOOLS) {
      const re = new RegExp(`${tool}:\\s*\\{[^}]*requiredCapabilities:\\s*\\["agent\\.read"\\]`);
      assertOk(re.test(permissionEngine), `${tool} must require agent.read only`);
    }
  });

  test("no HOD tool is classified as a draft/propose tool", () => {
    for (const tool of HOD_TOOLS) {
      assertOk(!tool.startsWith("prepare_"), `${tool} must not be a prepare_/write tool`);
      assertOk(tool !== "draft_action", "draft_action is not an HOD tool");
    }
  });

  test("HOD_READ_TOOLS lists every HOD read tool", () => {
    const m = permissionEngine.match(/HOD_READ_TOOLS = \[([\s\S]*?)\] as const/);
    assert.ok(m, "HOD_READ_TOOLS export not found");
    const listed = (m![1].match(/"[a-z_]+"/g) ?? []).map((s) => s.replace(/"/g, ""));
    for (const tool of HOD_TOOLS) {
      assertOk(listed.includes(tool), `${tool} not in HOD_READ_TOOLS`);
    }
  });

  // ── 2. Authorization gating ──────────────────────────────────────────────
  console.log("\n2. Authorization gating");

  const { canInvokeAgentTool, HOD_READ_ROLES } = await import(
    "../model-runtime/permission-engine"
  );

  test("HOD-context roles may invoke every HOD read tool", () => {
    for (const role of HOD_READ_ROLES) {
      for (const tool of HOD_TOOLS) {
        assertOk(canInvokeAgentTool(role, tool as never), `${role} must be allowed ${tool}`);
      }
    }
  });

  test("student/faculty/staff roles are denied every HOD read tool", () => {
    const deniedRoles = ["student", "faculty", "staff", "operator", "guardian", "parent"];
    for (const role of deniedRoles) {
      for (const tool of HOD_TOOLS) {
        assertOk(!canInvokeAgentTool(role, tool as never), `${role} must NOT be allowed ${tool}`);
      }
    }
  });

  test("HOD tools do not leak into the generic read-role bypass", () => {
    // faculty has agent.read via AGENT_READ_ROLES, but the dedicated HOD gate
    // must still deny them.
    assertOk(!canInvokeAgentTool("faculty", "get_hod_dashboard" as never), "faculty HOD dashboard denied");
  });

  // ── 3. Gateway dispatch wiring ───────────────────────────────────────────
  console.log("\n3. Gateway dispatch wiring");

  const gateway = readFileSync(
    new URL("../src/lib/agent/toolGateway.ts", import.meta.url),
    "utf8",
  );

  test("gateway dispatches every HOD tool", () => {
    for (const tool of HOD_TOOLS) {
      assertOk(gateway.includes(`case "${tool}":`), `gateway missing case for ${tool}`);
    }
  });

  test("gateway imports both HOD tool modules", () => {
    assertOk(gateway.includes("@/lib/agent/tools/hod/read-tools"), "gateway must import hod/read-tools");
    assertOk(gateway.includes("@/lib/agent/tools/hod/monitor-tools"), "gateway must import hod/monitor-tools");
  });

  // ── 4. Read-only source guarantees ───────────────────────────────────────
  console.log("\n4. Read-only source guarantees");

  const readTools = readFileSync(
    new URL("../src/lib/agent/tools/hod/read-tools.ts", import.meta.url),
    "utf8",
  );
  const monitorTools = readFileSync(
    new URL("../src/lib/agent/tools/hod/monitor-tools.ts", import.meta.url),
    "utf8",
  );

  test("HOD tools contain no INSERT/UPDATE/DELETE/UPSERT SQL", () => {
    const forbidden = /\b(INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|ON\s+CONFLICT\s+DO\s+UPDATE)\b/i;
    assertOk(!forbidden.test(readTools), "read-tools must never mutate institutional data");
    assertOk(!forbidden.test(monitorTools), "monitor-tools must never mutate institutional data");
  });

  test("HOD tools never dispatch notifications or start workflows", () => {
    for (const src of [readTools, monitorTools]) {
      assertOk(!src.includes("addNotification"), "no notification dispatch");
      assertOk(!src.includes("publishNotification"), "no notification publish");
      assertOk(!src.includes("withOutboxTransaction"), "no outbox/workflow writes");
      assertOk(!src.includes("sendTelegramMessage"), "no telegram dispatch");
    }
  });

  test("HOD tools never expose a generic endpoint/SQL execution tool", () => {
    for (const src of [readTools, monitorTools]) {
      assertOk(!src.includes("execute_api"), "no execute_api");
      assertOk(!src.includes("execute_sql"), "no execute_sql");
      assertOk(!src.includes("call_endpoint"), "no call_endpoint");
      assertOk(!src.includes("fetch("), "no raw fetch escape hatch");
    }
  });

  // ── 5. Department isolation guarantees ───────────────────────────────────
  console.log("\n5. Department isolation guarantees");

  test("resolver scopes to the full chaired-department set (home + junction)", () => {
    const resolver = readFileSync(
      new URL("../src/lib/hod/context-resolver.ts", import.meta.url),
      "utf8",
    );
    assertOk(resolver.includes("user_departments"), "resolver must read the user_departments junction");
    assertOk(resolver.includes("department_id"), "resolver must resolve department codes");
    assertOk(resolver.includes("scopedDepartmentCodes"), "resolver must expose the scope helper");
  });

  test("every scoped query uses ANY($1::text[]) over the resolved set", () => {
    // The authoritative multi-department pattern. A single `department_id = $1`
    // would miss chaired departments or (worse) leak when null.
    for (const src of [readTools, monitorTools]) {
      assertOk(src.includes("ANY($1::text[])"), "scoped queries must use ANY over the dept set");
    }
  });

  test("an HOD with no department scope fails closed, never leaks all", () => {
    assertOk(readTools.includes("DEPARTMENT_SCOPE_REQUIRED"), "read-tools must fail closed on missing scope");
    assertOk(monitorTools.includes("DEPARTMENT_SCOPE_REQUIRED"), "monitor-tools must fail closed on missing scope");
    // The old null-leak pattern (`$1::text IS NULL OR department_id = $1`) must
    // be gone.
    assertOk(!readTools.includes("IS NULL OR department_id"), "no null-leak pattern in read-tools");
    assertOk(!monitorTools.includes("IS NULL OR department_id"), "no null-leak pattern in monitor-tools");
  });

  test("an explicit department is honored only if the HOD chairs it", () => {
    assertOk(readTools.includes("OUTSIDE_DEPARTMENT_SCOPE"), "read-tools must reject a department the HOD does not chair");
  });

  test("no HOD tool accepts a caller-supplied department as authorization proof", () => {
    // The `department` arg is a filter, validated against the chaired set — it
    // is never trusted as scope. Assert the tools derive scope from ctx, not
    // from args, by checking the deptFilter/deptCodes helpers read from ctx.
    assertOk(readTools.includes("scopedDepartmentCodes(ctx)"), "read-tools scope comes from resolved context");
    assertOk(monitorTools.includes("scopedDepartmentCodes(ctx)"), "monitor-tools scope comes from resolved context");
  });

  // ── 6. Two-person academic-status rule ───────────────────────────────────
  console.log("\n6. Two-person academic-status rule");

  test("academic-status tool discloses the two-person rule and is read-only", () => {
    assertOk(monitorTools.includes("twoPersonRule"), "tool must disclose the two-person rule");
    assertOk(monitorTools.includes("cannot approve their own proposal"), "tool must state HOD cannot self-approve");
    // The tool must not write status_pending_approver or flag_status.
    assertOk(!monitorTools.includes("status_pending_approver ="), "tool must not mutate pending-approver state");
    assertOk(!monitorTools.includes("flag_status"), "tool must not sync gate flags");
  });

  // ── 7. Schema sync ───────────────────────────────────────────────────────
  console.log("\n7. Chat schema sync");

  const schema = readFileSync(
    new URL("../src/lib/schemas/bot.ts", import.meta.url),
    "utf8",
  );

  test("every HOD tool is in the chat schema tool enum", () => {
    for (const tool of HOD_TOOLS) {
      assertOk(schema.includes(`"${tool}"`), `${tool} missing from chat schema`);
    }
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