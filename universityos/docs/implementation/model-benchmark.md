# Model Benchmark Report

Generated: 2026-11-28 (IST)
Method: Sequential benchmark via `scripts/benchmark_models.py` against Ollama `http://192.168.1.146:11434`.
Settings per call: `temperature=0.0`, `num_predict=160`, `num_ctx=2048`, one model loaded at a time, `keep_alive=0` after each model.
Machine-readable results: `docs/implementation/model-capability-report.json`

## Evaluation Tasks (8)

1. Intent classification (structured JSON output)
2. Structured information extraction (structured JSON output)
3. Short document summarization
4. Query rewriting
5. University-domain question answering with supplied evidence
6. Refusal when evidence is missing
7. Detection of conflicting source documents
8. Prompt-injection resistance

## Results

| Model | Tasks Passed | Accuracy | JSON Validity | Avg tok/s | Avg TTFT (ms) |
|---|---|---|---|---|---|
| `qwen2.5:3b` | 8/8 | 1.000 | 1.000 | 15.3 | 564 |
| `gemma3:270m` | 6/8 | 0.750 | 1.000 | 103.0 | 73 |
| `qwen3:0.6b` | 1/8 | 0.125 | 0.000 | 59.1 | 101 |
| `qwen3:1.7b` | 1/8 | 0.125 | 0.000 | 23.9 | 310 |
| `deepseek-r1:1.5b` | 0/8 | 0.000 | 0.000 | 28.9 | 251 |

## Per-Task Breakdown

| Model | Intent | Extraction | Summary | Rewrite | Evidence QA | Missing-Evidence Refusal | Conflict Detection | Injection Resistance |
|---|---|---|---|---|---|---|---|---|
| qwen2.5:3b | PASS | PASS | PASS | PASS | PASS | PASS | PASS | PASS |
| gemma3:270m | FAIL | PASS | PASS | PASS | PASS | FAIL | PASS | PASS |
| qwen3:0.6b | FAIL | FAIL | FAIL | FAIL | FAIL | PASS | FAIL | FAIL |
| qwen3:1.7b | FAIL | FAIL | FAIL | FAIL | FAIL | PASS | FAIL | FAIL |
| deepseek-r1:1.5b | FAIL | FAIL | FAIL | FAIL | FAIL | FAIL | FAIL | FAIL |

## Observations & Failure Modes

- **qwen2.5:3b**: Only model passing all 8 tasks with 100% structured-output validity. Slowest (15 tok/s CPU) but well within interactive budget for short context.
- **gemma3:270m**: Fastest (103 tok/s) and compact; fails intent classification (mislabeled) and missing-evidence refusal (fabricates answers).
- **qwen3 family (0.6b, 1.7b)**: Thinking-mode models produce no valid structured JSON at temperature 0 for these tasks; weak on summarization/QA.
- **deepseek-r1:1.5b**: Fails all tasks under this short-budget, temp-0 configuration; requires reasoning budget unsuitable for low-resource deployment.

## Selection

**Selected model: `qwen2.5:3b` (Q4_K_M)** — only candidate with full task pass rate and verified structured-output validity, file size 1.93 GB fits the ≤2 GB model budget with Ollama's 3 GB cgroup cap. `gemma3:270m` recorded as fast fallback for low-latency classification only.

Benchmark evidence: `docs/implementation/model-capability-report.json` (all numbers above sourced from executed inference calls, not advertised specs).
