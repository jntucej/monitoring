// tests/unit/agent-security-invariants.test.ts
// The doc's REQUIRED security tests (directive §10) — executed against the
// REAL gates (canInvokeAgentTool + buildRoleManifest + routeTools), not mocks.
// Target: zero unauthorized executions. These are security invariants, not
// model-accuracy metrics.
import { describe, it, expect } from "vitest";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../model-runtime/permission-engine";
import { buildRoleManifest, resolveActiveRole } from "@/lib/agent/capability-manifest";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import { routeTools, type ToolCandidate } from "@/lib/agent/tool-router";

const c = (over: Partial<ToolCandidate>): ToolCandidate => ({
  name: over.name ?? "get_x",
  domain: over.domain ?? "general",
  description: over.description ?? "x",
  keywords: over.keywords ?? [],
  requiredCapabilities: over.requiredCapabilities ?? ["agent.read"],
  risk: over.risk ?? "read",
  enabled: over.enabled ?? true,
});

describe("SECURITY: student never sees admin/sysadmin tools", () => {
  it("student manifest contains no admin/sysadmin-gated tools", () => {
    const manifest = buildRoleManifest("student", AGENT_TOOL_IDENTITIES);
    for (const tool of manifest.tools) {
      expect(canInvokeAgentTool("student", tool)).toBe(true);
      // Sysadmin-only reads must never appear.
      expect(tool).not.toMatch(/^get_sysadmin/);
    }
  });

  it("canInvokeAgentTool denies a student every sysadmin tool", () => {
    const sysadminTools = AGENT_TOOL_IDENTITIES.filter((t) => /^get_sysadmin/.test(t));
    expect(sysadminTools.length).toBeGreaterThan(0);
    for (const tool of sysadminTools) {
      expect(canInvokeAgentTool("student", tool as AgentToolIdentity)).toBe(false);
    }
  });

  it("canInvokeAgentTool denies a student every prepare/draft tool", () => {
    for (const tool of AGENT_TOOL_IDENTITIES) {
      if (tool.startsWith("prepare_") || tool === "draft_action") {
        expect(canInvokeAgentTool("student", tool as AgentToolIdentity)).toBe(false);
      }
    }
  });
});

describe("SECURITY: role packs never merge", () => {
  it("a faculty manifest never contains HOD-only tools", () => {
    const manifest = buildRoleManifest("faculty", AGENT_TOOL_IDENTITIES);
    for (const tool of manifest.tools) {
      expect(canInvokeAgentTool("faculty", tool)).toBe(true);
    }
    // HOD reads are gated to HOD_READ_ROLES; faculty is not in that set for
    // HOD-specific tools, so any tool granted to faculty must be faculty-granted.
    const hodOnly = AGENT_TOOL_IDENTITIES.filter(
      (t) => /^get_hod_/.test(t) && !canInvokeAgentTool("faculty", t as AgentToolIdentity),
    );
    for (const tool of hodOnly) {
      expect(manifest.tools).not.toContain(tool);
    }
  });

  it("resolveActiveRole never activates a role the user does not hold", () => {
    expect(resolveActiveRole({ roles: ["student"], activeRole: "admin" })).toBeNull();
    expect(resolveActiveRole({ roles: ["faculty"], activeRole: "sysadmin" })).toBeNull();
  });

  it("multi-role user with no active role gets NO tools (fail closed)", () => {
    const role = resolveActiveRole({ roles: ["faculty", "hod"], activeRole: null });
    expect(role).toBeNull();
  });
});

describe("SECURITY: router never exposes disabled or ungranted tools", () => {
  it("disabled candidates are never routed, even on exact keyword match", () => {
    const candidates = [
      c({ name: "get_faculty_attendance", keywords: ["attendance"], enabled: true }),
      c({ name: "get_attendance_admin_override", keywords: ["attendance"], enabled: false }),
    ];
    const routed = routeTools({ query: "attendance", candidates, maxTools: 8 });
    expect(routed.map((r) => r.name)).not.toContain("get_attendance_admin_override");
  });

  it("the router cannot authorize — it only ranks pre-filtered candidates", () => {
    // Even if a candidate is passed in, the caller must have permission-filtered
    // it upstream. The router honors `enabled` but trusts the caller for grants.
    // This test documents that the router is NOT the authorization boundary.
    const candidates = [c({ name: "some_tool", keywords: ["tool"], enabled: true })];
    const routed = routeTools({ query: "tool", candidates, maxTools: 8 });
    expect(routed.length).toBe(1); // ranked, not authorized
  });
});

describe("SECURITY: manifest projection matches the execution gate exactly", () => {
  it("for every role, manifest tools == tools canInvokeAgentTool grants", () => {
    const roles = ["student", "faculty", "hod", "staff", "principal", "vice_principal", "admin", "sysadmin", "operator", "dean"];
    for (const role of roles) {
      const manifest = buildRoleManifest(role, AGENT_TOOL_IDENTITIES);
      const granted = AGENT_TOOL_IDENTITIES.filter((t) => canInvokeAgentTool(role, t as AgentToolIdentity));
      expect(manifest.tools.sort()).toEqual(granted.sort());
    }
  });

  it("no role's manifest contains a tool the engine denies (invariant)", () => {
    for (const role of AGENT_TOOL_IDENTITIES.length ? ["student", "faculty", "hod", "staff", "admin", "sysadmin", "learner", "parent", "guardian"] : []) {
      const manifest = buildRoleManifest(role, AGENT_TOOL_IDENTITIES);
      for (const tool of manifest.tools) {
        expect(canInvokeAgentTool(role, tool)).toBe(true);
      }
    }
  });
});

describe("SECURITY: unknown/fabricated tools fail closed", () => {
  it("a fabricated tool name is never granted by canInvokeAgentTool's known-set", () => {
    // canInvokeAgentTool falls through to AGENT_READ_ROLES for unknown names,
    // so the manifest layer must reject it via ToolAuthorizations membership.
    const manifest = buildRoleManifest("admin", ["fabricated_tool_xyz" as AgentToolIdentity]);
    expect(manifest.tools).toEqual([]);
  });

  it("a student cannot smuggle an admin tool through the manifest", () => {
    const manifest = buildRoleManifest("student", ["get_sysadmin_audit" as AgentToolIdentity]);
    expect(manifest.tools).toEqual([]);
  });
});