import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

export const errorRate = new Rate('errors');

const BASE = __ENV.BASE_URL || 'http://localhost';

// Scenario weights (Scenario C = mixed)
// Public endpoints (Scenario A)
const PUBLIC = [
  { path: '/', weight: 70 },
  { path: '/api/health', weight: 15 },
  { path: '/api/status', weight: 10 },
  { path: '/login', weight: 5 },
];
// Protected/API endpoints (Scenario B)
const PROTECTED = [
  { path: '/api/docs', weight: 1 },
  { path: '/api/feedback', weight: 1 },
  { path: '/api/exam/access', weight: 1 },
];

function pick(list) {
  const total = list.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const e of list) {
    r -= e.weight;
    if (r <= 0) return e.path;
  }
  return list[list.length - 1].path;
}

// Scenario selector via env: PUBLIC | PROTECTED | MIXED
const SCENARIO = __ENV.SCENARIO || 'MIXED';

export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '30s', target: 10 },
    { duration: '30s', target: 25 },
    { duration: '30s', target: 50 },
    { duration: '30s', target: 75 },
    { duration: '30s', target: 100 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    errors: ['rate<0.1'],
  },
};

export default function () {
  let path;
  if (SCENARIO === 'PUBLIC') path = pick(PUBLIC);
  else if (SCENARIO === 'PROTECTED') path = pick(PROTECTED);
  else path = Math.random() < 0.5 ? pick(PUBLIC) : pick(PROTECTED);

  const res = http.get(BASE + path, { tags: { scenario: SCENARIO, endpoint: path } });
  const ok = res.status === 200 || res.status === 302 || res.status === 401;
  check(res, {
    [`${SCENARIO} ${path} status`]: (r) => ok,
  }) || errorRate.add(1);

  sleep(1 + Math.random() * 2); // think time 1-3s
}
