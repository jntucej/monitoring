// tests/gate/routes/students-overview-route.test.ts
// Route-logic tests for GET /api/students/:id/overview — the professional,
// self-scoped per-student record BFF (HOD / Principal / Vice-Principal /
// Supervisor / Admin / Sysadmin). All persistence + the attendance verdict are
// mocked; assertions cover the response shape and the null-tolerant
// degradation paths (no data / no home gate / verdict unavailable).

jest.mock('@/lib/postgres', () => ({
  query: jest.fn(),
}));
jest.mock('@/server/policy/attendance-verdict', () => ({
  resolveAttendanceVerdict: jest.fn(),
}));
jest.mock('@/lib/api-chain', () => ({
  // Pass-through: run the handler with a synthesized auth context.
  withApiChain:
    (impl: (req: unknown, ctx: { auth: unknown }) => Promise<Response>) =>
    async (req: unknown, ctx: { auth: unknown }) => impl(req, ctx),
}));

import { query } from '@/lib/postgres';
import { resolveAttendanceVerdict } from '@/server/policy/attendance-verdict';
import { GET } from '@/app/api/students/[id]/overview/route';

const STUDENT_ID = '11111111-1111-1111-1111-111111111111';

function makeReq(pathname: string): Request {
  // The route only reads req.nextUrl.pathname + nextUrl search; a minimal
  // request with a nextUrl shim is enough.
  const req = new Request(`http://localhost${pathname}`);
  return Object.defineProperty(req, 'nextUrl', {
    value: new URL(`http://localhost${pathname}`),
  }) as Request;
}

const authCtx = { auth: { userId: 'auth-uuid', role: 'principal' } };

function qmock(fn: (sql: string, params?: unknown[]) => { rows: unknown[] }) {
  (query as unknown as jest.Mock).mockImplementation(fn);
}

// ok() wraps the payload as { success, data }; unwrap to `data` for shape checks.
function expectShape(j: { success: boolean; data: Record<string, unknown> }) {
  const o = j.data;
  expect(j.success).toBe(true);
  expect(o.studentId).toBe(STUDENT_ID);
  expect(o).toHaveProperty('identity');
  expect(o).toHaveProperty('attendance');
  expect(o).toHaveProperty('verdict');
  expect(o).toHaveProperty('timeline');
  expect(o).toHaveProperty('movement');
  expect(o).toHaveProperty('complaints');
  const att = o.attendance as { present: number; absent: number; late: number; total: number; pct: number };
  expect(att).toMatchObject({ present: expect.any(Number), absent: expect.any(Number), late: expect.any(Number), total: expect.any(Number), pct: expect.any(Number) });
  expect(o.movement).toHaveProperty('byDay');
  expect(o.movement).toHaveProperty('today');
  return o;
}

describe('GET /api/students/:id/overview', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    (resolveAttendanceVerdict as unknown as jest.Mock).mockResolvedValue({
      status: 'ELIGIBLE',
      aggregatePct: 82,
      config: { eligibleMinPct: 75, condonationMinPct: 50 },
      conductedPeriods: 40,
      hallTicketLocked: false,
      safeBunksOrNeeded: { type: 'SAFE_BUNKS', count: 3 },
      condonationRemedyAvailable: false,
    });
  });

  it('returns a missing student (identity null) with zeroed aggregates, no crash', async () => {
    qmock(() => ({ rows: [] }));
    const res = await GET(makeReq(`/api/students/${STUDENT_ID}/overview`) as never, authCtx as never);
    expect(res.status).toBe(200);
    const j = await res.json();
    const o = expectShape(j);
    expect(o.identity).toBeNull();
    const att = o.attendance as { total: number; pct: number };
    expect(att.total).toBe(0);
    expect(att.pct).toBe(0);
    expect((o.movement as { today: unknown }).today).toBeNull();
  });

  it('returns a full record with attendance aggregate + verdict + timelines', async () => {
    qmock((sql: string, params?: unknown[]) => {
      const p = params ?? [];
      if (sql.includes('FROM public.users') && sql.includes('student_details')) {
        return {
          rows: [
            {
              id: STUDENT_ID, name: 'Ada', email: 'ada@x.edu', phone: '1',
              uniqueId: 'ADM24CSE001', status: 'ACTIVE', departmentId: 'd1',
              roll: '001', year: 3, section: 'CSE', batch: '2023', studentType: 'HM',
              gender: 'female', hostelBlock: 'B4', roomNumber: '12',
              hostelCurfewTime: '21:00', wardenName: 'Ms. Warden',
            },
          ],
        };
      }
      if (sql.includes('attendance_records') && sql.includes('INTERVAL')) {
        // 30-day aggregate
        if (sql.includes('FILTER')) return { rows: [{ present: 24, absent: 6, late: 4, total: 34 }] };
      }
      if (sql.includes("date >= CURRENT_DATE - INTERVAL '14 days'") && sql.includes('present')) {
        return { rows: [{ day: '2026-12-01', present: 1, absent: 0, late: 0 }] };
      }
      if (sql.includes('curfew_violations')) {
        return { rows: [{ day: '2026-12-08', check_in: '2026-12-08T08:10:00Z', check_out: null, curfew_violations: 1 }] };
      }
      if (sql.includes('movement_logs') && sql.includes('FILTER')) {
        return { rows: [{ day: '2026-12-01', ins: 1, outs: 1 }] };
      }
      if (sql.includes('complaints')) {
        return { rows: [{ open: 2, total: 5 }] };
      }
      void p;
      return { rows: [] };
    });

    const res = await GET(makeReq(`/api/students/${STUDENT_ID}/overview`) as never, authCtx as never);
    expect(res.status).toBe(200);
    const j = await res.json();
    const o = expectShape(j);
    expect(o.identity).toMatchObject({ name: 'Ada', roll: '001', hostelBlock: 'B4', studentType: 'HM' });
    expect((o.attendance as { present: number }).present).toBe(24);
    expect((o.verdict as { status: string }).status).toBe('ELIGIBLE');
    expect((o.movement as { today: { curfew_violations: number } }).today.curfew_violations).toBe(1);
    expect((o.complaints as { open: number }).open).toBe(2);
  });

  it('degrades verdict to null when the verdict resolver throws (never a 500)', async () => {
    qmock((sql: string) => {
      if (sql.includes('FROM public.users')) {
        return { rows: [{ id: STUDENT_ID, name: 'Ada', roll: '001' }] };
      }
      return { rows: [] };
    });
    (resolveAttendanceVerdict as unknown as jest.Mock).mockRejectedValue(new Error('no policy row'));
    const res = await GET(makeReq(`/api/students/${STUDENT_ID}/overview`) as never, authCtx as never);
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.data.verdict).toBeNull();
  });

  it('skips the home-gate default-post query when the student has no gate_id', async () => {
    // The overview BFF does not reference the gate default-post (that lives in
    // /api/operator/my-schedule), so here we just confirm no query is issued
    // with an empty param array against a $1 placeholder (which would 422).
    qmock((sql: string, params?: unknown[]) => {
      // Guard: no call may pass fewer params than $-placeholders it uses.
      const placeholders = (sql.match(/\$\d+/g) || []).length;
      if (placeholders > 0 && (params ?? []).length === 0) {
        throw new Error('query with placeholders but no params — would be a Postgres error');
      }
      return { rows: [] };
    });
    const res = await GET(makeReq(`/api/students/${STUDENT_ID}/overview`) as never, authCtx as never);
    expect(res.status).toBe(200);
    // identity is null → the complaints-by-roll branch is skipped (roll undefined)
    // so no complaints query is issued with a null key.
    const j = await res.json();
    expect(j.data.complaints).toMatchObject({ open: 0, total: 0 });
  });
});
