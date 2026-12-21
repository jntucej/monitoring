// tests/gate/routes/anomalies-incident-api.test.ts
// Phase 5: Incident Visibility & Investigation API tests.
jest.mock('@/middleware/authorization', () => ({
  withAuthorization: (h: any) => h,
}));
jest.mock('@/lib/rate-limit', () => ({ withRateLimit: (h: any) => h }));
jest.mock('@/lib/postgres', () => ({ query: jest.fn() }));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn(async () => true) }));

import { GET as listGet } from '@/app/api/anomalies/route';
import { GET as detailGet } from '@/app/api/anomalies/[id]/route';
import { query } from '@/lib/postgres';
import { logAuditEvent } from '@/lib/audit';
import { NextRequest as ShimNextRequest } from '../helpers/next-server';

const mockQuery = query as jest.Mock;
const mockAudit = logAuditEvent as jest.Mock;

function req(path: string, query = '') {
  return new ShimNextRequest(`http://x${path}${query ? `?${query}` : ''}`, { method: 'GET' }) as any;
}

const auth = (role: string, extra: Record<string, unknown> = {}) =>
  ({ userId: '00000000-0000-0000-0000-000000000001', role, ...extra }) as any;

beforeEach(() => {
  mockQuery.mockReset();
  mockAudit.mockReset();
});

describe('GET /api/anomalies — incident listing', () => {
  it('paginates and reports total/hasMore to admin', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ n: '42' }] }); // COUNT
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'A1' }, { id: 'A2' }] }); // page

    const res = await listGet(req('/api/anomalies', 'status=OPEN&limit=2&offset=0'), { auth: auth('admin') });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.count).toBe(2);
    expect(body.data.total).toBe(42);
    expect(body.data.hasMore).toBe(true);

    const listCall = mockQuery.mock.calls[1];
    expect(listCall[0]).toContain('LIMIT $');
    expect(listCall[0]).toContain('OFFSET $');
    expect(listCall[0]).toContain('ORDER BY CASE f.severity');
    expect(listCall[1]).toContain(2); // limit
    expect(listCall[1]).toContain(0); // offset
  });

  it('supports status/type/severity/time-range filters as parameters', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ n: '0' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    const res = await listGet(
      req('/api/anomalies', 'status=RESOLVED&type=PROXY_RISK&severity=HIGH&from=2027-01-01&to=2027-01-31'),
      { auth: auth('admin') },
    );
    expect(res.status).toBe(200);

    const listCall = mockQuery.mock.calls[1];
    const sql = listCall[0] as string;
    const params = listCall[1] as unknown[];
    expect(sql).toContain("f.status = $");
    expect(sql).toContain("f.anomaly_type = $");
    expect(sql).toContain("f.severity = $");
    expect(sql).toContain("f.created_at >= $");
    expect(sql).toContain("f.created_at <= $");
    expect(params).toEqual(expect.arrayContaining(['RESOLVED', 'PROXY_RISK', 'HIGH', '2027-01-01', '2027-01-31']));
  });

  it('expands severity_min into the inclusive severity set', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ n: '0' }] });
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await listGet(req('/api/anomalies', 'severity_min=HIGH'), { auth: auth('admin') });
    const listCall = mockQuery.mock.calls[1];
    const sql = listCall[0] as string;
    expect(sql).toContain('f.severity IN ($2, $3)');
    expect(listCall[1]).toEqual(['OPEN', 'HIGH', 'CRITICAL', 50, 0]);
  });

  it('rejects invalid status, severity and person_id', async () => {
    for (const qs of ['status=BOGUS', 'severity=BOGUS', 'severity_min=BOGUS', 'person_id=not-a-uuid', 'role=ghost']) {
      mockQuery.mockReset();
      mockQuery.mockResolvedValue({ rows: [] });
      const res = await listGet(req('/api/anomalies', qs), { auth: auth('admin') });
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.success).toBe(false);
    }
  });

  it('scopes operator and worker to their assigned_role', async () => {
    for (const role of ['operator', 'worker'] as const) {
      mockQuery.mockReset();
      mockQuery.mockResolvedValueOnce({ rows: [{ n: '0' }] });
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await listGet(req('/api/anomalies'), { auth: auth(role) });
      const listCall = mockQuery.mock.calls[1];
      expect(listCall[0]).toContain(`f.assigned_role = $`);
      expect(listCall[1]).toContain(role);
    }
  });

  it('scopes hod to their department from the profile', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ n: '0' }] }); // COUNT
    mockQuery.mockResolvedValueOnce({ rows: [] }); // list
    // NOTE: hod profile query happens before COUNT; order: profile, count, list
    mockQuery.mockReset();
    mockQuery.mockResolvedValueOnce({ rows: [{ department_code: 'CSE' }] }); // profile
    mockQuery.mockResolvedValueOnce({ rows: [{ n: '1' }] }); // COUNT
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'A1' }] }); // list

    const res = await listGet(req('/api/anomalies'), { auth: auth('hod') });
    expect(res.status).toBe(200);
    const listCall = mockQuery.mock.calls[2];
    expect(listCall[0]).toContain('COALESCE(f.department_code, u.department_code) = $');
    expect(listCall[1]).toContain('CSE');
  });

  it('denies roles outside the anomaly queue scope', async () => {
    mockQuery.mockReset();
    const res = await listGet(req('/api/anomalies'), { auth: auth('student') });
    expect(res.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('GET /api/anomalies/[id] — incident detail', () => {
  const ANOM_ID = '11111111-1111-4111-8111-111111111111';

  function mockDetailRows() {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: ANOM_ID,
          person_id: '22222222-2222-4222-8222-222222222222',
          anomaly_type: 'PROXY_RISK',
          severity: 'HIGH',
          status: 'OPEN',
          evidence_json: { punch: { gate: 'gate-1', ts: '2027-01-05T09:00:00Z' } },
          department_code: 'CSE',
          person_department_code: 'CSE',
        },
      ],
    });
    mockQuery.mockResolvedValueOnce({ rows: [{ id: 'MV-1', gate_id: 'gate-1' }] }); // movement
    mockQuery.mockResolvedValueOnce({ rows: [] }); // audit_trail
  }

  it('returns the incident, correlated events and evidence provenance to admin', async () => {
    mockDetailRows();
    const res = await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('admin') });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.incident.id).toBe(ANOM_ID);
    expect(body.data.correlatedEvents).toHaveLength(1);
    expect(body.data.evidenceProvenance.evidenceJson.punch.gate).toBe('gate-1');
  });

  it('404s when the flag is not visible to the caller', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });
    const res = await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('operator') });
    expect(res.status).toBe(404);
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('403s an HOD viewing a flag outside their department', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: ANOM_ID, person_id: '22222222-2222-4222-8222-222222222222', anomaly_type: 'PROXY_RISK', status: 'OPEN', person_department_code: 'ECE' }],
    });
    mockQuery.mockResolvedValueOnce({ rows: [{ department_code: 'CSE' }] }); // profile
    const res = await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('hod') });
    expect(res.status).toBe(403);
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('403s an HOD when the flagged person has no department (no cross-dept leak)', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ id: ANOM_ID, person_id: '22222222-2222-4222-8222-222222222222', anomaly_type: 'PROXY_RISK', status: 'OPEN', person_department_code: null }],
    });
    mockQuery.mockResolvedValueOnce({ rows: [{ department_code: 'CSE' }] }); // profile
    const res = await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('hod') });
    expect(res.status).toBe(403);
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('rejects malformed ids and out-of-scope roles', async () => {
    let res = await detailGet(req('/api/anomalies/not-a-uuid'), { auth: auth('admin') });
    expect(res.status).toBe(400);

    res = await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('student') });
    expect(res.status).toBe(403);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('audit-logs ANOMALY_VIEWED on a successful read', async () => {
    mockDetailRows();
    await detailGet(req(`/api/anomalies/${ANOM_ID}`), { auth: auth('admin') });
    expect(mockAudit).toHaveBeenCalledTimes(1);
    const entry = mockAudit.mock.calls[0][0];
    expect(entry.action).toBe('ANOMALY_VIEWED');
    expect(entry.details.anomalyId).toBe(ANOM_ID);
  });
});
