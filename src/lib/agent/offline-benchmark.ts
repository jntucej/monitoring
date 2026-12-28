// src/lib/agent/offline-benchmark.ts
// Phase G §9 (G9): offline model-capability / routing benchmark harness.
//
// Uses MOCKED model responses and static token estimates. NO Ollama, NO
// inference, NO new model. It measures the DETERMINISTIC parts of the system
// (intent classification, tool/workflow selection, no-tool decisions, exposure
// counts, model-call counts) and labels everything that would require real
// inference as UNMEASURED.
//
// The model-configurations to compare (A/B/C/D) are recorded here as
// metadata; actual latency/RAM/accuracy are NOT claimed.

export interface BenchmarkCase {
  id: string;
  /** The user request. */
  query: string;
  /** The expected deterministic classification (ground truth). */
  expectedClass: "no_tool" | "deterministic" | "ambiguous" | "complex";
  expectedWorkflow?: string;
  expectedExposure?: number;
  expectedLlmCalls?: number;
}

export interface BenchmarkResult {
  case: BenchmarkCase;
  predictedClass: string;
  predictedWorkflow: string | null;
  exposure: number;
  llmCalls: number;
  correct: boolean;
  /** Static estimate only. */
  inputTokensEst: number;
}

export interface ModelConfig {
  id: "A" | "B" | "C" | "D";
  model: string;
  description: string;
}

/** The model configurations to evaluate (recorded metadata, not executed). */
export const MODEL_CONFIGS: ModelConfig[] = [
  { id: "A", model: "qwen3:0.6b", description: "current M1 + deterministic router" },
  { id: "B", model: "qwen3:1.7b", description: "deterministic workflows + 1.7B" },
  { id: "C", model: "qwen2.5:3b", description: "existing RAG-class model baseline" },
  { id: "D", model: "lfm2.5:1.2b", description: "alt lightweight (licensing/Ollama compat TBD)" },
];

/**
 * Run a benchmark case against the deterministic catalog. `classify` is the
 * router/workflow matcher; `expose` computes the exposed tool count. Both are
 * deterministic (no LLM), so this measures the orchestration layer, not a
 * model. The optional model-call budget is tracked per case.
 */
export function runBenchmarkCase(
  c: BenchmarkCase,
  classify: (q: string) => { workflow: string | null; class: string },
  expose: (q: string) => number,
): BenchmarkResult {
  const cls = classify(c.query);
  const exposure = expose(c.query);
  const predictedClass = cls.workflow ? "deterministic" : cls.class;
  const predictedWorkflow = cls.workflow ?? null;
  // A deterministic match means 0 model calls for execution; a language path
  // means 1.
  const llmCalls = cls.workflow ? 0 : 1;
  const correct =
    predictedClass === c.expectedClass &&
    (c.expectedWorkflow ? predictedWorkflow === c.expectedWorkflow : true) &&
    (c.expectedExposure === undefined ? true : exposure === c.expectedExposure) &&
    (c.expectedLlmCalls === undefined ? true : llmCalls === c.expectedLlmCalls);
  return {
    case: c,
    predictedClass,
    predictedWorkflow,
    exposure,
    llmCalls,
    correct,
    inputTokensEst: Math.ceil((`system+tools+query:${c.query.length}`).length / 4),
  };
}

export interface BenchmarkReport {
  total: number;
  correct: number;
  accuracy: number;
  avgLlmCalls: number;
  maxExposure: number;
  results: BenchmarkResult[];
}

export function runBenchmark(
  cases: BenchmarkCase[],
  classify: (q: string) => { workflow: string | null; class: string },
  expose: (q: string) => number,
): BenchmarkReport {
  const results = cases.map((c) => runBenchmarkCase(c, classify, expose));
  const correct = results.filter((r) => r.correct).length;
  const avgLlmCalls = results.length
    ? results.reduce((a, r) => a + r.llmCalls, 0) / results.length
    : 0;
  const maxExposure = results.reduce((a, r) => Math.max(a, r.exposure), 0);
  return {
    total: results.length,
    correct,
    accuracy: results.length ? correct / results.length : 0,
    avgLlmCalls,
    maxExposure,
    results,
  };
}
