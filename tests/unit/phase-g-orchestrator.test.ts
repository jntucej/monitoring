// tests/unit/phase-g-orchestrator.test.ts
// Phase G §3/§6/§12: user task orchestrator, parallel/sequential execution,
// composite workflows, bounded execution, result compression, and
// request-level accounting. Mocked gateway; no inference, no DB.
import { describe, it, expect, vi } from "vitest";
import {
  orchestrate,
  buildDefaultWorkflowCatalog,
  type OrchestratorDeps,
} from "@/lib/agent/task-orchestrator";
import { requestAccounting, RequestAccounting } from "@/lib/agent/request-accounting";
import type { AgentToolResult } from "@/lib/agent/toolGateway";
import type { AuthContext } from "@/lib/authContext";

const auth = { userId: "u-faculty", role: "faculty" } as AuthContext;
const scope = { institutionId: "inst-1", departmentIds: ["d-1"], classIds: ["c-1"], subjectIds: ["s-1"] };

const ok = (data: unknown): AgentToolResult => ({ tool: "x", ok: true, data });
const catalog = buildDefaultWorkflowCatalog();

function deps(over: Partial<OrchestratorDeps> = {}): OrchestratorDeps {
  return {
    execute: vi.fn(async (_a, tool) => {
      if (tool === "get_faculty_attendance") return ok({ total: 60, present: 54 });
      if (tool === "get_faculty_roster") return ok({ students: new Array(60).fill(0), classIds: ["c-1"] });
      if (tool === "get_faculty_timetable") return ok([{ s: 1 }, { s: 2 }]);
      return ok({});
    }) as any,
    workflows: catalog,
    record: vi.fn() as any,
    ...over,
  };
}

describe("G3/G4: orchestrator request classes", () => {
  it("deterministic workflow: zero LLM calls, parallel reads, compact DTO", async () => {
    const d = deps();
    const r = await orchestrate(auth, "show my attendance summary and percentage", scope, d);
    expect(r.requestClass).toBe("deterministic");
    expect(r.status).toBe("executed");
    expect(r.llmInvocations).toBe(0); // no model calls
    expect(r.skippedInference).toBe(true);
    expect(r.backendOps).toBe(2);
    expect(r.parallelOps).toBe(2); // both reads in one batch
    expect(r.sequentialOps).toBe(0);
    // Compact DTO — no raw 60-student array, computed percentage.
    expect(r.payload).toEqual({ total_students: 60, present: 54, absent: 6, attendance_percentage: 90 });
  });

  it("no-tool request: zero backend ops, clarification or single reply", async () => {
    const d = deps();
    const r = await orchestrate(auth, "hi", scope, d);
    expect(r.backendOps).toBe(0);
    expect(r.requestClass).toBe("no_tool");
    expect(["clarify", "replied"]).toContain(r.status);
  });

  it("a single conversational reply is ONE LLM call, no backend ops", async () => {
    const d = deps({ converse: vi.fn(async () => "Hello!") as any });
    const r = await orchestrate(auth, "explain the grading rubric", scope, d);
    expect(r.status).toBe("replied");
    expect(r.llmInvocations).toBe(1);
    expect(r.backendOps).toBe(0);
    expect((d.converse as any).mock.calls.length).toBe(1);
  });

  it("accounting is recorded per request (inference skipped flag + op counts)", async () => {
    const recorded: any[] = [];
    const d = deps({ record: (i: any) => recorded.push(i) });
    await orchestrate(auth, "show my attendance summary", scope, d);
    expect(recorded.length).toBe(1);
    expect(recorded[0].requestType).toBe("deterministic_workflow");
    expect(recorded[0].modelInferenceSkipped).toBe(true);
    expect(recorded[0].llmInvocations).toBe(0);
    expect(recorded[0].backendOps).toBe(2);
  });
});

describe("G5: composite workflows", () => {
  it("bundles multiple reads into one workflow with a bounded step count", () => {
    const wf = catalog.all.find((w) => w.id === "attendance.class_summary")!;
    expect(wf.steps.length).toBe(2); // bounded, not unbounded fan-out
  });

  it("read and write are not mixed: workflows use read tools only", () => {
    for (const wf of catalog.all) {
      for (const step of wf.steps) {
        expect(step.tool.startsWith("prepare_")).toBe(false);
        expect(step.tool).not.toBe("draft_action");
      }
    }
  });

  it("aggregation returns a compact DTO, not raw records", async () => {
    const d = deps();
    const r = await orchestrate(auth, "attendance summary", scope, d);
    // No 60-item raw array leaks into the payload.
    expect(JSON.stringify(r.payload)).not.toContain("c-1", );
    expect((r.payload as any).attendance_percentage).toBe(90);
  });
});

describe("adversarial repairs (bounded executor + write rejection)", () => {
  it("a workflow step that is a write tool is rejected, not silently executed", async () => {
    const writeCatalog = {
      all: [] as any[],
      match: (_q: string, _s: unknown) => ({
        id: "w",
        domain: "attendance",
        intents: ["w"],
        steps: [{ tool: "prepare_attendance", batch: "read" }],
        aggregate: (rs: any[]) => ({ results: rs.length }),
      }) as any,
    };
    const d = deps({ workflows: writeCatalog });
    const r = await orchestrate(auth, "w", scope, d);
    // The write step is intercepted: it never reaches the gateway, so backend
    // ops that actually ran = 0, and the aggregator recorded the error count.
    expect(r.backendOps).toBe(0); // no read op ran (the only step was a write)
    expect((d.execute as any)?.mock?.calls?.length ?? 0).toBe(0);
  });

  it("fan-out is bounded even for a huge custom batch (MAX_BATCH_SIZE cap)", async () => {
    let maxConcurrent = 0;
    let concurrent = 0;
    const hugeCatalog = {
      all: [] as any[],
      match: (_q: string, _s: unknown) => ({
        id: "huge",
        domain: "attendance",
        intents: ["huge"],
        // 50 steps, all in one batch — must be capped, not fanned out unbounded.
        steps: new Array(50).fill(null).map((_, i) => ({ tool: "get_faculty_roster" as const, batch: "read" })),
        aggregate: (rs: any[]) => ({ ops: rs.length }),
      }) as any,
    };
    const d = deps({
      workflows: hugeCatalog,
      execute: vi.fn(async () => {
        concurrent++;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await new Promise((res) => setTimeout(res, 5));
        concurrent--;
        return ok({});
      }) as any,
    });
    await orchestrate(auth, "huge", scope, d);
    // Concurrency is capped at MAX_BATCH_SIZE (8), never 50.
    expect(maxConcurrent).toBeLessThanOrEqual(8);
  });

  it("total workflow steps are capped (MAX_STEPS_PER_WORKFLOW)", async () => {
    const hugeCatalog = {
      all: [] as any[],
      match: (_q: string, _s: unknown) => ({
        id: "huge2",
        domain: "attendance",
        intents: ["huge"],
        steps: new Array(50).fill(null).map((_, i) => ({ tool: "get_faculty_roster" as const, batch: `b${i}` })),
        aggregate: (rs: any[]) => ({ ops: rs.length }),
      }) as any,
    };
    const d = deps({ workflows: hugeCatalog });
    const r = await orchestrate(auth, "huge", scope, d);
    expect(r.backendOps).toBe(10); // capped at MAX_STEPS_PER_WORKFLOW
  });
});

describe("G6: parallel vs sequential execution + partial failure", () => {
  it("partial backend failure yields a partial result, not a throw", async () => {
    const d = deps({
      execute: vi.fn(async (_a: unknown, tool: string) => {
        if (tool === "get_faculty_roster") return { tool, ok: false, data: { error: "TIMEOUT" } } as AgentToolResult;
        return ok(tool === "get_faculty_attendance" ? { total: 60, present: 54 } : {});
      }) as any,
    });
    const r = await orchestrate(auth, "attendance summary", scope, d);
    // Aggregation must still produce a bounded DTO despite one failed op.
    expect(r.status).toBe("executed");
    expect((r.payload as any).attendance_percentage).toBe(90); // from the succeeded op
  });

  it("concurrency is bounded per request (one batch, not uncontrolled fan-out)", async () => {
    let concurrent = 0;
    let maxConcurrent = 0;
    const d = deps({
      execute: vi.fn(async () => {
        concurrent++;
        maxConcurrent = Math.max(maxConcurrent, concurrent);
        await new Promise((res) => setTimeout(res, 20));
        concurrent--;
        return ok({ total: 60, present: 54 });
      }) as any,
    });
    await orchestrate(auth, "attendance summary", scope, d);
    expect(maxConcurrent).toBeLessThanOrEqual(2); // at most the batch size
  });
});

describe("G2: request accounting aggregation", () => {
  it("computes p50/p95/p99 over a bounded buffer", () => {
    const acc = new RequestAccounting(100);
    for (let i = 1; i <= 100; i++) {
      acc.record({
        requestId: `r${i}`, userRef: "u", activeRole: "faculty",
        requestType: "deterministic_workflow", llmInvocations: i <= 90 ? 0 : 1,
        modelId: "none", inputTokensEst: 0, outputTokensEst: 0,
        toolsExposed: 0, backendOps: i, sequentialOps: 0, parallelOps: i,
        toolErrors: 0, retries: 0, orchestrationMs: i * 10, responseMs: i * 10,
        cacheHit: false, modelInferenceSkipped: true,
      });
    }
    const agg = acc.aggregate();
    expect(agg.count).toBe(100);
    expect(agg.llmInvocations.p50).toBe(0);
    expect(agg.llmInvocations.p95).toBe(1); // index 95 lands in the 10 high values
    expect(agg.llmInvocations.p99).toBe(1);
    expect(agg.backendOps.p50).toBe(51); // index round(0.5*99)=50 -> value 51
    expect(agg.backendOps.p95).toBe(95); // index round(0.95*99)=95 -> value 95
    expect(agg.byRequestType.deterministic_workflow).toBe(100);
  });

  it("does not retain more than its bound (no unbounded growth)", () => {
    const acc = new RequestAccounting(3);
    for (let i = 0; i < 50; i++) {
      acc.record({
        requestId: `r${i}`, userRef: "u", activeRole: "faculty", requestType: "no_tool",
        llmInvocations: 0, modelId: "none", inputTokensEst: 0, outputTokensEst: 0,
        toolsExposed: 0, backendOps: 0, sequentialOps: 0, parallelOps: 0, toolErrors: 0,
        retries: 0, orchestrationMs: 0, responseMs: 0, cacheHit: false, modelInferenceSkipped: true,
      });
    }
    expect(acc.aggregate().count).toBe(3);
  });
});
