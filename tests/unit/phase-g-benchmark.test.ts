// tests/unit/phase-g-benchmark.test.ts
// Phase G §9: offline benchmark harness over the deterministic catalog —
// mocked, no inference. Verifies the harness measures what it claims and that
// deterministic workflows drive LLM calls to zero.
import { describe, it, expect } from "vitest";
import {
  runBenchmark,
  MODEL_CONFIGS,
  type BenchmarkCase,
} from "@/lib/agent/offline-benchmark";
import { buildDefaultWorkflowCatalog } from "@/lib/agent/task-orchestrator";

const catalog = buildDefaultWorkflowCatalog();

// Deterministic classify/expose from the catalog (no LLM).
function classify(q: string) {
  const wf = catalog.match(q, { institutionId: null, departmentIds: [], classIds: [], subjectIds: [] });
  return { workflow: wf?.id ?? null, class: wf ? "deterministic" : "no_tool" };
}
function expose(q: string): number {
  // A matched workflow exposes its step count; otherwise 0 (no tool selection).
  const wf = catalog.match(q, { institutionId: null, departmentIds: [], classIds: [], subjectIds: [] });
  return wf ? wf.steps.length : 0;
}

const cases: BenchmarkCase[] = [
  { id: "1", query: "show my attendance summary", expectedClass: "deterministic", expectedWorkflow: "attendance.class_summary", expectedExposure: 2, expectedLlmCalls: 0 },
  { id: "2", query: "what's my timetable today", expectedClass: "deterministic", expectedWorkflow: "timetable.user_schedule", expectedExposure: 1, expectedLlmCalls: 0 },
  { id: "3", query: "who are my students this term", expectedClass: "deterministic", expectedWorkflow: "students.authorized_class_overview", expectedExposure: 1, expectedLlmCalls: 0 },
  { id: "4", query: "hello", expectedClass: "no_tool", expectedExposure: 0, expectedLlmCalls: 1 },
];

describe("G9: offline benchmark harness", () => {
  it("measures deterministic-workflow selection + zero-LLM execution", () => {
    const report = runBenchmark(cases, classify, expose);
    expect(report.total).toBe(4);
    expect(report.correct).toBe(4); // all deterministic + no-tool predictions match
    expect(report.accuracy).toBe(1);
  });

  it("reports the average LLM-call count (deterministic cases contribute 0)", () => {
    const report = runBenchmark(cases, classify, expose);
    // 3 deterministic (0 calls each) + 1 no-tool (1 call) = 1/4 avg.
    expect(report.avgLlmCalls).toBeCloseTo(0.25, 5);
  });

  it("bounds exposure (max tools exposed across cases)", () => {
    const report = runBenchmark(cases, classify, expose);
    expect(report.maxExposure).toBe(2);
  });

  it("records the model configs as metadata (not executed claims)", () => {
    expect(MODEL_CONFIGS.map((m) => m.id)).toEqual(["A", "B", "C", "D"]);
    // No real latency/RAM/accuracy numbers are produced here.
    expect(MODEL_CONFIGS.find((m) => m.id === "A")?.model).toBe("qwen3:0.6b");
  });

  it("token figures are labelled estimates, not measurements", () => {
    const report = runBenchmark(cases, classify, expose);
    // inputTokensEst is a static estimate (present, finite, > 0).
    for (const r of report.results) {
      expect(Number.isFinite(r.inputTokensEst)).toBe(true);
      expect(r.inputTokensEst).toBeGreaterThan(0);
    }
  });
});
