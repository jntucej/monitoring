import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

export const errorRate = new Rate('errors');

const BASE = __ENV.BASE_URL || 'http://localhost';
const PUBLIC = ['/', '/api/health', '/api/status'];
const PROTECTED = ['/api/docs', '/api/feedback', '/api/exam/access'];

function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
const SCENARIO = __ENV.SCENARIO || 'MIXED';

export const options = {
  stages: [
    { duration: '10s', target: 5 },   // baseline
    { duration: '5s',  target: 200 }, // spike
    { duration: '10s', target: 5 },   // recovery
  ],
  thresholds: {
    http_req_duration: ['p(95)<1000'],
    errors: ['rate<1'],
  },
};

export default function () {
  const list = SCENARIO === 'PUBLIC' ? PUBLIC : (SCENARIO === 'PROTECTED' ? PROTECTED : PUBLIC);
  const path = pick(list);
  const res = http.get(BASE + path, { tags: { scenario: SCENARIO, endpoint: path } });
  const ok = res.status === 200 || res.status === 302 || res.status === 401;
  check(res, { [`${SCENARIO} ${path} status`]: (r) => ok }) || errorRate.add(1);
  sleep(0.5 + Math.random());
}
