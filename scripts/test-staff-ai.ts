/* eslint-disable @typescript-eslint/no-explicit-any */
import assert from "node:assert";
import {
  canInvokeAgentTool,
  ToolAuthorizations,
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

async function main() {
  console.log("====================================================");
  console.log("🧪 STAFF AI OPERATIONS UNIT TEST SUITE");
  console.log("====================================================\n");

  const staffTools = [
    "get_staff_context",
    "get_staff_responsibility_summary",
    "prepare_staff_attendance",
    "prepare_staff_duty_action",
    "prepare_staff_request",
    "prepare_staff_request_action",
    "prepare_staff_circular_ack",
    "prepare_staff_circular_noted",
    "prepare_staff_profile_update",
    "prepare_staff_notification_read",
    "prepare_staff_meal_review",
    "prepare_staff_interest_poll_vote",
    "prepare_staff_menu_item_interest",
    "prepare_staff_support_ticket",
    "prepare_staff_support_comment",
    "prepare_staff_announcement_dismissal",
    "prepare_staff_campus_assistant",
    "prepare_staff_role_request",
  ];

  console.log("1. Permission engine — staff tool authorizations");
  for (const tool of staffTools) {
    test(`${tool} is registered in ToolAuthorizations`, () => {
      assert.ok(ToolAuthorizations[tool], `${tool} missing`);
    });
  }

  console.log("\n2. Permission engine — staff role can invoke staff tools");
  test("staff role can invoke prepare_staff_attendance", () => {
    assert.ok(canInvokeAgentTool("staff", "prepare_staff_attendance"));
  });
  test("staff role can invoke get_staff_context", () => {
    assert.ok(canInvokeAgentTool("staff", "get_staff_context"));
  });
  test("student role cannot invoke prepare_staff_attendance", () => {
    assert.ok(!canInvokeAgentTool("student", "prepare_staff_attendance"));
  });
  test("staff is in AGENT_DRAFT_ROLES", () => {
    assert.ok(AGENT_DRAFT_ROLES.has("staff"));
  });
  test("staff is in AGENT_READ_ROLES", () => {
    assert.ok(AGENT_READ_ROLES.has("staff"));
  });

  console.log("\n====================================================");
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log("====================================================");
  process.exit(failed > 0 ? 1 : 0);
}

main();