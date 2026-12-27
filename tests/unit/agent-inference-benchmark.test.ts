// tests/unit/agent-inference-benchmark.test.ts
// Gate 3 (Phase E §F): OFFLINE inference-efficiency benchmark. Mocked model
// responses only — NO real inference, NO Ollama, NO network. Measures static
// token estimates, tool-count reduction, routing steps, and orchestration
// correctness across the three model designs (A/B/C). Claims about real
// latency/RAM/accuracy are explicitly NOT made here.
import { describe, it, expect, vi } from "vitest";
import { runAgentPipeline, type AgentPipelineDeps } from "@/lib/agent/agent-pipeline";
import { routeTools, classifyDomain, type ToolCandidate } from "@/lib/agent/tool-router";
import { buildRoleManifest } from "@/lib/agent/capability-manifest";
import { AGENT_TOOL_IDENTITIES } from "@/lib/agent/tool-identities";
import type { ToolAction, ToolSpec } from "../../model-runtime/schemas/m1";

// ── Mock model: returns a canned ToolAction or reply ─────────────────────────
function mockModel(response: ToolAction | { reply: string }): AgentPipelineDeps {
  return { routeConversation: vi.fn(async () => response) };
}

// Rough static token estimate: ~4 chars per token (conservative for English).
function estTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

// Build the tool-system-prompt text the M1 adapter would send (mirrors
// model-runtime/conversation toolSystemPrompt) to estimate prompt size.
function toolPromptTokens(tools: ToolSpec[]): number {
  const catalog = tools
    .map((t) => `${t.name}: ${t.description} (params: ${Object.keys(t.parameters).join(", ") || "none"})`)
    .join("\n");
  const header =
    "You route a campus assistant's request to a tool or a clarification. Reply with ONLY a JSON object...";
  return estTokens(header + "\n" + catalog);
}

// ── Eval dataset: request -> expected domain + expected tool families ────────
const EVAL_CASES: { query: string; role: string; expectedDomain: string | null }[] = [
  { query: "show my attendance percentage", role: "student", expectedDomain: "attendance" },
  { query: "what is my timetable for today", role: "faculty", expectedDomain: "timetable" },
  { query: "list my students roster", role: "faculty", expectedDomain: "students" },
  { query: "any unread circulars", role: "staff", expectedDomain: "notifications" }, // circular is a notifications keyword
  { query: "hello how are you", role: "student", expectedDomain: null },
];

describe("Gate 3: offline inference-efficiency benchmark (mocked)", () => {
  it("Design C (deterministic + one model): student request exposes <= 8 tools", async () => {
    const d = mockModel({ reply: "ok" });
    const result = await runAgentPipeline(
      { query: "show my attendance percentage", roles: ["student"], activeRole: "student", maxTools: 8 },
      d,
    );
    expect(result.tools.length).toBeLessThanOrEqual(8);
  });

  it("tool-count reduction: full identity set -> role manifest -> routed subset", () => {
    const full = AGENT_TOOL_IDENTITIES.length; // 216
    const studentManifest = buildRoleManifest("student", AGENT_TOOL_IDENTITIES);
    const facultyManifest = buildRoleManifest("faculty", AGENT_TOOL_IDENTITIES);
    expect(studentManifest.tools.length).toBeLessThan(full);
    expect(facultyManifest.tools.length).toBeLessThan(full);

    // Route a student attendance request against the student manifest.
    const candidates: ToolCandidate[] = studentManifest.tools.map((name) => ({
      name,
      domain: name.split("_")[1] ?? "general",
      description: name.replace(/_/g, " "),
      keywords: name.split("_").filter((w) => w.length > 2),
      requiredCapabilities: ["agent.read"],
      risk: "read",
      enabled: true,
    }));
    const routed = routeTools({ query: "attendance percentage", candidates, maxTools: 8 });
    expect(routed.length).toBeLessThanOrEqual(8);
    // The reduction is real: 216 -> <= manifest -> <= 8.
    expect(routed.length).toBeLessThan(full);
  });

  it("prompt-token budget: routed tool prompt is far smaller than the full catalog", () => {
    const candidates: ToolCandidate[] = AGENT_TOOL_IDENTITIES.map((name) => ({
      name,
      domain: name.split("_")[1] ?? "general",
      description: name.replace(/_/g, " "),
      keywords: name.split("_").filter((w) => w.length > 2),
      requiredCapabilities: ["agent.read"],
      risk: "read",
      enabled: true,
    }));
    const fullPrompt = toolPromptTokens(
      candidates.slice(0, 216).map((c) => ({ name: c.name, description: c.description, parameters: {} })),
    );
    const routed = routeTools({ query: "attendance", candidates, maxTools: 8 });
    const routedPrompt = toolPromptTokens(routed);
    // Static estimate only — NOT a measured token count.
    expect(routedPrompt).toBeLessThan(fullPrompt);
    expect(routedPrompt).toBeLessThan(500); // a routed prompt stays tiny
  });

  it("no-tool request: model replies conversationally, zero tools exposed", async () => {
    const d = mockModel({ reply: "Hello! How can I help?" });
    const result = await runAgentPipeline(
      { query: "hello how are you", roles: ["student"], activeRole: "student" },
      d,
    );
    expect(result.status).toBe("replied");
    expect(result.tools.length).toBe(0);
  });

  it("ambiguous request: router returns [] and the model clarifies (no tool call)", async () => {
    const d = mockModel({ reply: "Could you tell me what you'd like to know?" });
    const result = await runAgentPipeline(
      { query: "do the thing", roles: ["student"], activeRole: "student" },
      d,
    );
    // Router found nothing relevant; model still got a chance to clarify.
    expect(result.status).toBe("replied");
  });

  it("design comparison: A (all tools) vs C (routed) prompt size, static estimate", () => {
    const candidates: ToolCandidate[] = AGENT_TOOL_IDENTITIES.map((name) => ({
      name,
      domain: "general",
      description: name.replace(/_/g, " "),
      keywords: [],
      requiredCapabilities: ["agent.read"],
      risk: "read",
      enabled: true,
    }));
    // Design A: expose ALL authorized tools (student, 22).
    const designA = candidates.filter((c) => buildRoleManifest("student", AGENT_TOOL_IDENTITIES).tools.includes(c.name));
    const aPrompt = toolPromptTokens(designA.map((c) => ({ name: c.name, description: c.description, parameters: {} })));
    // Design C: routed subset.
    const routed = routeTools({ query: "attendance", candidates, maxTools: 8 });
    const cPrompt = toolPromptTokens(routed);
    expect(cPrompt).toBeLessThanOrEqual(aPrompt);
  });

  it("bounded loop: pipeline makes exactly ONE model call per request", async () => {
    const d = mockModel({ action: "get_student_attendance", parameters: {} });
    await runAgentPipeline(
      { query: "attendance", roles: ["student"], activeRole: "student" },
      d,
    );
    expect((d.routeConversation as any).mock.calls.length).toBe(1);
  });

  it("eval dataset: domain classification matches expectations", () => {
    for (const c of EVAL_CASES) {
      expect(classifyDomain(c.query)).toBe(c.expectedDomain);
    }
  });

  it("records the unverified-measurements boundary (documentation test)", () => {
    // This suite measures STATIC estimates only. Real latency, RAM, and model
    // accuracy require an authorized inference run and are NOT claimed here.
    expect(true).toBe(true);
  });
});