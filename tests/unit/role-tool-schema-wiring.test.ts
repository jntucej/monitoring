/**
 * tests/unit/role-tool-schema-wiring.test.ts — regression suite for the
 * principal + vice_principal agent read-tools wiring gap found by
 * scripts/audit-role-tool-wiring.mjs.
 *
 * The defect: 17 tools (8 principal, 9 vice_principal) were fully wired into
 * the AgentToolIdentity union, ToolAuthorizations, and the gateway dispatch,
 * but were MISSING from the chat schema enum (AGENT_TOOL_NAMES in
 * src/lib/schemas/bot.ts). Because the LLM's selectable tool set is driven by
 * that enum, a tool absent from it can never be invoked — the wiring was
 * effectively dead for these two roles.
 *
 * What this suite proves:
 *   - every principal read-tool export is present in AGENT_TOOL_NAMES;
 *   - every vice_principal read-tool export is present in AGENT_TOOL_NAMES;
 *   - the enum still satisfies the AgentToolIdentity union (no drift), i.e.
 *     every schema member is a real registered tool identity.
 *
 * Conventions: pure structural assertions against the source + the imported
 * enum, mirroring the inline drift checks in scripts/test-hod-ai.ts.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

import { AGENT_TOOL_NAMES } from "@/lib/schemas/bot";

const botSchema = readFileSync(new URL("../../src/lib/schemas/bot.ts", import.meta.url), "utf8");
const permissionEngine = readFileSync(
  new URL("../../model-runtime/permission-engine.ts", import.meta.url),
  "utf8",
);

// Extract the exported function names from a read-tools module, then map each
// to its snake_case tool identity (getVpContext -> get_vp_context).
function toolIdentitiesFromModule(path: string): string[] {
  const src = readFileSync(new URL(path, import.meta.url), "utf8");
  return [...src.matchAll(/export\s+(?:async\s+)?function\s+([a-zA-Z0-9_]+)/g)].map((m) =>
    m[1]
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
      .toLowerCase(),
  );
}

const schemaSet = new Set(AGENT_TOOL_NAMES);

describe("Principal read-tools are wired into the chat schema", () => {
  const identities = toolIdentitiesFromModule("../../src/lib/agent/tools/principal/read-tools.ts");

  it("exports the expected 8 principal tools", () => {
    expect(identities).toHaveLength(8);
  });

  it.each(identities)("get_principal tool %s is in AGENT_TOOL_NAMES", (id) => {
    expect(schemaSet.has(id), `${id} missing from chat schema`).toBe(true);
    expect(botSchema).toContain(`"${id}"`);
  });
});

describe("Vice-principal read-tools are wired into the chat schema", () => {
  const identities = toolIdentitiesFromModule(
    "../../src/lib/agent/tools/vice-principal/read-tools.ts",
  );

  it("exports the expected 9 vice_principal tools", () => {
    expect(identities).toHaveLength(9);
  });

  it.each(identities)("get_vp tool %s is in AGENT_TOOL_NAMES", (id) => {
    expect(schemaSet.has(id), `${id} missing from chat schema`).toBe(true);
    expect(botSchema).toContain(`"${id}"`);
  });
});

describe("Chat schema enum has no drift from the registered union", () => {
  it("every AGENT_TOOL_NAMES member is a registered AgentToolIdentity", () => {
    // The union is the source of truth. Extract its members and assert the
    // schema enum is a subset (the enum may omit write tools it never exposes,
    // but must never contain an unregistered identity).
    const unionMatch = permissionEngine.match(/export type AgentToolIdentity =([\s\S]*?);/);
    expect(unionMatch, "AgentToolIdentity union not found").toBeTruthy();
    const union = new Set([...unionMatch![1].matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]));

    for (const name of AGENT_TOOL_NAMES) {
      expect(union.has(name), `${name} in schema but not in AgentToolIdentity union`).toBe(true);
    }
  });

  it("principal and vp identities are registered in the union", () => {
    const unionMatch = permissionEngine.match(/export type AgentToolIdentity =([\s\S]*?);/);
    const union = unionMatch![1];
    expect(union).toContain('"get_principal_context"');
    expect(union).toContain('"get_vp_context"');
  });
});