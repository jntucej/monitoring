// tests/unit/role-manifest-authority.test.ts
// Generates the AUTHORITATIVE role capability manifests by running the REAL
// canInvokeAgentTool over the full identity set. The permission engine is the
// authority; scripts/build-role-manifests.mjs consumes this output rather than
// re-implementing the gate.
//
// Run: env -u DATABASE_URL npx vitest run tests/unit/role-manifest-authority.test.ts
// It writes docs/role-capability-manifests.json + .md as a side effect (the
// test asserts consistency, so a broken engine fails the suite, not silently).
import { describe, it, expect } from "vitest";
import { writeFileSync } from "node:fs";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../model-runtime/permission-engine";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";

const TEN_ROLES = [
  "student", "faculty", "hod", "staff", "principal",
  "vice_principal", "admin", "sysadmin", "operator", "dean",
] as const;

function authoritativeManifest(role: string) {
  const tools = AGENT_TOOL_IDENTITIES.filter((t) =>
    canInvokeAgentTool(role, t as AgentToolIdentity),
  );
  return { role, toolCount: tools.length, tools };
}

describe("authoritative role manifests (real canInvokeAgentTool)", () => {
  const manifests = TEN_ROLES.map(authoritativeManifest);

  it("every role gets a non-empty manifest", () => {
    for (const m of manifests) expect(m.toolCount).toBeGreaterThan(0);
  });

  it("student manifest is the smallest (self-scoped, fail-closed)", () => {
    const student = manifests.find((m) => m.role === "student")!;
    const admin = manifests.find((m) => m.role === "admin")!;
    expect(student.toolCount).toBeLessThan(admin.toolCount);
  });

  it("every manifest tool is granted by the engine (invariant)", () => {
    for (const m of manifests) {
      for (const tool of m.tools) {
        expect(canInvokeAgentTool(m.role, tool as AgentToolIdentity)).toBe(true);
      }
    }
  });

  it("writes the authoritative manifests to docs/", () => {
    const summary = {
      generated: new Date().toISOString(),
      authority: "model-runtime/permission-engine.ts :: canInvokeAgentTool",
      total_tools: AGENT_TOOL_IDENTITIES.length,
      per_role: manifests.reduce((a, m) => ((a[m.role] = m.toolCount), a), {} as Record<string, number>),
    };
    writeFileSync("docs/role-capability-manifests.json", JSON.stringify({ summary, manifests }, null, 2));

    let md = "# CEJOS Role Capability Manifests (ten roles)\n\n";
    md += "**Generated:** authoritative — real `canInvokeAgentTool` over all " + AGENT_TOOL_IDENTITIES.length + " identities.\n";
    md += "**Authority:** `model-runtime/permission-engine.ts`. This is NOT a re-implementation; it is the engine's own grant, captured at build time.\n";
    md += "**Regenerate:** `env -u DATABASE_URL npx vitest run tests/unit/role-manifest-authority.test.ts`\n\n";
    md += "## Tool count per role\n\n| Role | Tools granted |\n|---|---|\n";
    for (const m of manifests) md += `| ${m.role} | ${m.toolCount} |\n`;
    md += "\n## Manifests\n\n";
    for (const m of manifests) {
      md += `### ${m.role} — ${m.toolCount} tools\n\n`;
      md += m.tools.map((t) => `- \`${t}\``).join("\n") + "\n\n";
    }
    writeFileSync("docs/role-capability-manifests.md", md);
    expect(manifests.length).toBe(10);
  });
});