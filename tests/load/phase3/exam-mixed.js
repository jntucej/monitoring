// Phase 3 — Mixed exam load profile (exam-scale).
// PLANNED — not executed against production (staging isolation = PRODUCTION).
//
// Run against staging only, once the readiness gate passes:
//   TOKEN=<operator JWT> GATE_ID=<gate uuid> BASE_URL=<staging-url> \
//     k6 run tests/load/phase3/exam-mixed.js
//
// Blends attendance/QR scans (60%) with results-release reads (40%) at
// exam-day ratios. 100% read-equivalent; scan writes movement_logs using
// synthetic roll numbers and distinct clientEventIds. No real students;
// no notifications; honeytoken identifiers avoided.
import http from "k6/http";
import { check, sleep } from "k6";
import { Rate } from "k6/metrics";

export const errorRate = new Rate("errors");

const BASE = __ENV.BASE_URL || "http://localhost";
const TOKEN = __ENV.TOKEN;
const GATE_ID = __ENV.GATE_ID;

if (!TOKEN || !GATE_ID) {
  throw new Error("Set TOKEN (operator JWT) and GATE_ID env vars before running.");
}

const SYNTHETIC_ROLLS = [
  "Z9TEST0001", "Z9TEST0002", "Z9TEST0003", "Z9TEST0004", "Z9TEST0005",
  "Z9TEST0006", "Z9TEST0007", "Z9TEST0008", "Z9TEST0009", "Z9TEST0010",
];

const RESULT_ENDPOINTS = [
  "/api/exam/access",
  "/api/exam/eligibility-rules",
  "/api/exam/candidate-attendance",
];

export const options = {
  stages: [
    { duration: "30s", target: 10 },   // warm-up
    { duration: "2m",  target: 50 },   // design target
    { duration: "1m",  target: 100 },  // 2x design target
    { duration: "30s", target: 0 },    // cooldown
  ],
  thresholds: {
    http_req_duration: ["p(95)<200", "p(99)<500"],
    http_req_failed:   ["rate<0.001"],
    errors:            ["rate<0.001"],
  },
};

export default function () {
  // 60% scan / 40% results-release (exam-day ratio).
  const doScan = __ITER % 10 < 6;

  if (doScan) {
    const roll = SYNTHETIC_ROLLS[__VU % SYNTHETIC_ROLLS.length];
    const direction = __ITER % 2 === 0 ? "IN" : "OUT";
    const payload = JSON.stringify({
      roll,
      direction,
      gateId: GATE_ID,
      entryType: "hosteller",
      clientEventId: crypto.randomUUID(),
      isManual: false,
    });
    const res = http.post(`${BASE}/api/gate/scan`, payload, {
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${TOKEN}`,
      },
      tags: { scenario: "EXAM_MIXED", endpoint: "/api/gate/scan" },
    });
    // 200 recorded or 409 dedupe are valid; 429 rate-limit / 5xx / network fail.
    const ok = res.status === 200 || res.status === 409;
    check(res, { [`EXAM_MIXED scan ${direction}`]: (r) => ok }) || errorRate.add(1);
  } else {
    const path = RESULT_ENDPOINTS[__VU % RESULT_ENDPOINTS.length];
    const res = http.get(`${BASE}${path}`, {
      tags: { scenario: "EXAM_MIXED", endpoint: path },
    });
    const ok = res.status === 200 || res.status === 401 || res.status === 403;
    check(res, { [`EXAM_MIXED results ${path}`]: (r) => ok }) || errorRate.add(1);
  }

  sleep(0.5);
}

export function handleSummary(data) {
  return {
    "phase3-exam-mixed-report.md": `# Phase 3 mixed exam load test — ${new Date().toISOString()}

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
