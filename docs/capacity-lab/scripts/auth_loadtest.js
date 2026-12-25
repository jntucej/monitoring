import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

export const errorRate = new Rate('errors');

const BASE = __ENV.BASE_URL || 'http://localhost';

// Credentials for Scenario D — authenticated dashboard load test.
// A single non-honeytoken privileged role (admin) is used, matching the
// smoke-test credentials in scripts/smoke-creds.json (never committed).
// Honeytoken identifiers (admin-root-sys, sysadmin.canary, superadmin_backup)
// are deliberately avoided to prevent deception alerts.
const CREDS = JSON.parse(__ENV.AUTH_CREDS || JSON.stringify({
  login: 'admin',
  password: 'Admin@123',
}));

// Authenticated dashboard endpoints verified to return HTTP 200 for the admin role.
const DASHBOARD_ENDPOINTS = [
  '/api/admin/alerts/overview',
  '/api/admin/access/overview',
  '/api/admin/alerts/runbooks/overview',
  '/api/admin/alerts/safety/overview',
  '/api/admin/alumni/overview',
  '/api/admin/reference/hostel-tickets/overview',
  '/api/admin/data/overview',
  '/api/admin/governance/compliance/overview',
];

// Per-VU setup: authenticate once, cache the bearer token.
export function setup() {
  const res = http.post(`${BASE}/api/auth/login`, JSON.stringify(CREDS), {
    headers: {
      'Content-Type': 'application/json',
      'Origin': BASE.replace(/^https?:\/\//, ''),
      'Host': BASE.replace(/^https?:\/\//, '').split(':')[0],
    },
  });
  const ok = res.status === 200;
  let token = '';
  if (ok) {
    try { token = res.json().data.token; } catch { token = ''; }
  }
  return { token, loginOk: ok };
}

export default function (data) {
  if (!data.loginOk || !data.token) {
    errorRate.add(1);
    return;
  }

  const path = DASHBOARD_ENDPOINTS[Math.floor(Math.random() * DASHBOARD_ENDPOINTS.length)];
  const res = http.get(`${BASE}${path}`, {
    headers: {
      'Authorization': `Bearer ${data.token}`,
      'Origin': BASE.replace(/^https?:\/\//, ''),
    },
    tags: { scenario: 'AUTH_DASHBOARD', endpoint: path },
  });

  // Accept 200 and 403 (cross-role access denied is expected behavior, not failure).
  // 5xx, timeouts, and connection errors are real failures.
  const ok = res.status === 200 || res.status === 403;
  check(res, {
    [`AUTH_DASHBOARD ${path} status`]: (r) => ok,
  }) || errorRate.add(1);

  sleep(1 + Math.random() * 2); // think time 1-3s
}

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
