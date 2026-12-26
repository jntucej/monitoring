// Phase 3 — Results-release load profile (exam-scale).
// PLANNED — not executed against production (staging isolation = PRODUCTION).
//
// Run against staging only, once the readiness gate passes:
//   BASE_URL=<staging-url> k6 run tests/load/phase3/exam-results.js
//
// Read-only exam-result spike simulation. Students/parents check published
// results. Endpoints return 401/403 for unauthenticated VUs (expected auth
// gate exercised, not a failure). 5xx/timeouts/connection errors are failures.
//
// Safety: 100% read-only; no credentials guessing; no mutations.
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

export const errorRate = new Rate("errors");

const BASE = __ENV.BASE_URL || "http://localhost";

const RESULT_ENDPOINTS = [
  "/api/exam/access",
  "/api/exam/eligibility-rules",
  "/api/exam/candidate-attendance",
];

export const options = {
  stages: [
    { duration: "30s", target: 25 },   // warm-up
    { duration: "2m",  target: 75 },   // design target: results-release spike
    { duration: "1m",  target: 150 },  // 2x design target
    { duration: "30s", target: 0 },    // cooldown
  ],
  thresholds: {
    http_req_duration: ["p(95)<200", "p(99)<500"],
    http_req_failed:   ["rate<0.001"],
    errors:            ["rate<0.001"],
  },
};

export default function () {
  const path = RESULT_ENDPOINTS[__VU % RESULT_ENDPOINTS.length];
  const res = http.get(`${BASE}${path}`, {
    tags: { scenario: "EXAM_RESULTS", endpoint: path },
  });

  // 200/401/403 acceptable (auth gate exercised). 5xx/timeout/network = failure.
  const ok = res.status === 200 || res.status === 401 || res.status === 403;
  check(res, {
    [`EXAM_RESULTS ${path} status`]: (r) => ok,
  }) || errorRate.add(1);

  sleep(0.5 + Math.random());
}

export function handleSummary(data) {
  return {
    "phase3-exam-results-report.md": `# Phase 3 exam results release load test — ${new Date().toISOString()}

\`\`\`json
${JSON.stringify(
  {
    "http_req_duration": data.metrics.http_req_duration,
    "http_req_failed": data.metrics.http_req_failed,
    "checks": data.metrics.checks,
    "vus": data.metrics.vus,
    "errors": data.metrics.errors,
  },
  null,
  2
)}
\`\`\`
`,
  };
}
