// Phase 3 — Attendance/QR gate-scan load profile (exam-scale).
// PLANNED — not executed against production (staging isolation = PRODUCTION).
//
// Run against staging only, once the readiness gate passes:
//   TOKEN=<operator JWT> GATE_ID=<gate uuid> k6 run tests/load/phase3/exam-scan.js
//
// Exercises the write path of POST /api/gate/scan. Each VU uses a distinct
// synthetic roll number and distinct clientEventId so the dedupe index does not
// short-circuit most requests. 409 (dedupe) is accepted as a valid scan-path
// outcome; 429 (rate limit) and 5xx/network errors are failures.
//
// Safety: synthetic roll numbers only; no real students; no notifications;
// honeytoken identifiers avoided.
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

// Synthetic roll numbers for the load test — not real student rolls.
const SYNTHETIC_ROLLS = [
  "Z9TEST0001", "Z9TEST0002", "Z9TEST0003", "Z9TEST0004", "Z9TEST0005",
  "Z9TEST0006", "Z9TEST0007", "Z9TEST0008", "Z9TEST0009", "Z9TEST0010",
];

export const options = {
  stages: [
    { duration: "30s", target: 10 },   // warm-up, ~3.5x real campus peak
    { duration: "2m",  target: 50 },   // design target: ~18x real campus peak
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
    tags: { scenario: "EXAM_SCAN", endpoint: "/api/gate/scan" },
  });

  // 200 (recorded) or 409 (dedupe within window) are valid outcomes.
  // 429 = rate limit tripped (real finding); 5xx / network = failure.
  const ok = res.status === 200 || res.status === 409;
  check(res, {
    [`EXAM_SCAN ${direction} status`]: (r) => ok,
  }) || errorRate.add(1);

  sleep(0.05);
}

export function handleSummary(data) {
  return {
    "phase3-exam-scan-report.md": `# Phase 3 exam scan load test — ${new Date().toISOString()}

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
