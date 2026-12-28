// tests/unit/phase-f-pipeline-governance.test.ts
// Phase F §7 (minimal exposure) through the pipeline with governance context:
// the model receives ONLY the minimum eligible, request-relevant tool set.
import { describe, it, expect, vi } from "vitest";
import { runAgentPipeline } from "@/lib/agent/agent-pipeline";
import { buildCapabilityRecords, createRegistry, type CapabilityRegistry } from "@/lib/agent/capability-registry";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import { canInvokeAgentTool, type AgentToolIdentity } from "../../model-runtime/permission-engine";
import type { ResourceScope } from "@/lib/agent/scope-resolver";

const SCOPE: ResourceScope = {
  institutionId: "inst-1",
  departmentIds: ["dept-cse"],
  classIds: ["class-it-2y"],
  subjectIds: ["subj-dbms"],
};

// Build a governance context where ONLY the given capabilities are enabled.
function gov(enabledIds: string[], over: { role?: string; userId?: string; individual?: never } = {}) {
  const registry: CapabilityRegistry = createRegistry(buildCapabilityRecords(AGENT_TOOL_IDENTITIES));
  for (const id of enabledIds) registry.records.get(id)!.state = "enabled";
  return {
    registry,
    individual: { restrictions: [], exceptions: [] },
    scope: SCOPE,
    global: { agentEnabled: true },
    institution: { denyAll: false, domainEnabled: () => true },
    now: "2026-12-28T00:00:00Z",
    userId: over.userId ?? "u-1",
  };
}

function mockModel(resp: { reply: string } | { action: string; parameters?: Record<string, unknown> }) {
  return { routeConversation: vi.fn(async () => resp) };
}

const FAC_ATT = "get_faculty_attendance";
const FAC_MRK = "get_faculty_marks";

describe("F5: governance-gated pipeline discovery (minimum exposure)", () => {
  it("exposes exactly the relevant enabled tool — not the whole role manifest", async () => {
    const g = gov([FAC_ATT, FAC_MRK]);
    const d = mockModel({ reply: "ok" });
    const result = await runAgentPipeline(
      { query: "show my attendance percentage", roles: ["faculty"], activeRole: "faculty", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed.map((t: { name: string }) => t.name)).toContain(FAC_ATT);
    // marks is enabled but irrelevant to this request -> not exposed
    expect(exposed.map((t: { name: string }) => t.name)).not.toContain(FAC_MRK);
    expect(result.tools).toEqual(exposed);
  });

  it("nothing enabled (all review_required) -> ZERO tools, model replies conversationally", async () => {
    const g = gov([]); // no capability enabled
    const d = mockModel({ reply: "I can help with that." });
    const result = await runAgentPipeline(
      { query: "show my attendance percentage", roles: ["faculty"], activeRole: "faculty", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed).toEqual([]);
    expect(result.status).toBe("replied");
  });

  it("a student context never exposes a faculty tool, even if faculty enabled it", async () => {
    // Enable a faculty tool + a student tool; student active role must not see the faculty one.
    const g = gov([FAC_ATT, "get_student_attendance"]);
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      { query: "show my attendance", roles: ["student"], activeRole: "student", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed.map((t: { name: string }) => t.name)).toContain("get_student_attendance");
    expect(exposed.map((t: { name: string }) => t.name)).not.toContain(FAC_ATT);
  });

  it("individual restriction removes the tool from discovery", async () => {
    const g = gov([FAC_ATT]);
    g.individual = {
      restrictions: [
        { userId: "u-1", capabilityId: FAC_ATT, reason: "suspended", authorizedBy: "admin", at: "now" },
      ],
      exceptions: [],
    };
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      { query: "show my attendance", roles: ["faculty"], activeRole: "faculty", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed.map((t: { name: string }) => t.name)).not.toContain(FAC_ATT);
  });

  it("an individual exception adds a tool the role lacks to discovery", async () => {
    // get_faculty_timetable is NOT in the student role grant, but a valid exception grants it.
    const g = gov(["get_faculty_timetable"]);
    g.userId = "u-stu";
    g.individual = {
      restrictions: [],
      exceptions: [
        { userId: "u-stu", capabilityId: "get_faculty_timetable", until: "2027-01-01T00:00:00Z", authorizedBy: "principal", reason: "temporary" },
      ],
    };
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      { query: "show my timetable", roles: ["student"], activeRole: "student", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed.map((t: { name: string }) => t.name)).toContain("get_faculty_timetable");
  });

  it("exposure never exceeds the configured maximum", async () => {
    const many = AGENT_TOOL_IDENTITIES.filter((t) =>
      canInvokeAgentTool("faculty", t as AgentToolIdentity),
    );
    const g = gov(many);
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      {
        query: "attendance marks timetable roster dashboard",
        roles: ["faculty"],
        activeRole: "faculty",
        maxTools: 2,
        governance: g,
      },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed.length).toBeLessThanOrEqual(2);
  });

  it("a global disable exposes zero tools even when capabilities are enabled", async () => {
    const g = gov([FAC_ATT]);
    g.global = { agentEnabled: false };
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      { query: "show my attendance", roles: ["faculty"], activeRole: "faculty", governance: g },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    expect(exposed).toEqual([]);
  });

  it("an ungoverned pipeline call keeps pre-Phase-F behavior (role manifest pool)", async () => {
    // No governance field -> candidate pool is the whole role manifest (legacy).
    const d = mockModel({ reply: "ok" });
    await runAgentPipeline(
      { query: "show my attendance", roles: ["faculty"], activeRole: "faculty" },
      d,
    );
    const exposed = (d.routeConversation as any).mock.calls[0][1] ?? [];
    // Legacy: role-granted tools are eligible for exposure.
    expect(exposed.length).toBeGreaterThan(0);
  });
});
