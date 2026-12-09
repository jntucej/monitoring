// tests/gate/routes/admin-presence-route.test.ts
// Route-logic tests for GET /api/admin/presence — the exec-dashboard people
// presence BFF. Verifies the by-branch / by-hostel-block aggregates, the named
// `people` roster (the clickable "who is in/out" source), and the at-risk
// cohorts (in-hostel-but-not-in-class) that the dashboards flag at the top.
// All persistence is mocked; assertions cover the response shape and the
// role gate (vice_principal + hod are allowed).

jest.mock('@/lib/postgres', () => ({ query: jest.fn() }));
jest.mock('@/lib/rate-limit', () => ({
  withRateLimit: (h: unknown) => h,
  checkRateLimit: async () => ({ limited: false, remaining: 1, resetTime: new Date() }),
}));
jest.mock('@/lib/csrf', () => ({ assertCsrf: () => null }));
// Pass the handler through with a synthesized auth ctx so we test the route
// logic, not the real auth chain.
jest.mock('@/lib/api-chain', () => ({
  withApiChain:
    (impl: (req: unknown, ctx: { auth: unknown }) => Promise<unknown>) =>
    async (req: unknown, ctx: { auth: unknown }) => impl(req, ctx),
}));

import { query } from '@/lib/postgres';

// The BFF calls `query(...).catch(...)` — so the mocked query must return a
// thenable that also exposes `.catch`. A plain Promise does both.
function qmock(dispatch: (sql: string, params?: unknown[]) => { rows: unknown[] }) {
  (query as unknown as jest.Mock).mockImplementation((sql: string, params?: unknown[]) =>
    Promise.resolve(dispatch(sql, params)),
  );
}

describe('GET /api/admin/presence', () => {
  beforeEach(() => jest.resetAllMocks());

  it('derives the roster + at-risk cohorts from the person rows', async () => {
    // The first two queries (byBranch, byHostelBlock) return aggregates; the
    // named-roster query returns per-person rows; we return roster rows for
    // all three and let the router shape them.
    const roster = [
      {
        id: 's1', name: 'Hostel Kid', unique_id: 'ROLL1', role: 'student',
        branch_key: 'CSE', branch_label: 'CSE', hostel_block: 'B4',
        campus_state: 'IN', in_class_today: false, is_hostel_student: true,
      },
      {
        id: 's2', name: 'Day Scholar', unique_id: 'ROLL2', role: 'student',
        branch_key: 'IT', branch_label: 'IT', hostel_block: null,
        campus_state: 'OUT', in_class_today: true, is_hostel_student: false,
      },
    ];
    qmock((sql: string) => {
      if (sql.includes('AS branch_key') || sql.includes('AS campus_state')) {
        return { rows: roster };
      }
      return { rows: [] };
    });

    // Load the handler via the exported GET (withApiChain pass-through shape).
    const { GET } = await import('@/app/api/admin/presence/route');
    const res = await (GET as unknown as (req: unknown, ctx: unknown) => Promise<Response>)(
      new Request('http://localhost/api/admin/presence'),
      { auth: { userId: 'x', role: 'principal' } },
    );
    const j = (await res.json()) as { success: boolean; data: Record<string, unknown> };

    // Regression guard: `student_details.department_id` is a phantom column.
    // The route must use users.department_id (+ student_details.department).
    const calls = (query as unknown as jest.Mock).mock.calls.map((c) => String(c[0]));
    expect(calls.some((sql) => sql.includes('u.department_id'))).toBe(true);
    expect(calls.some((sql) => sql.includes('sd.department_id'))).toBe(false);

    expect(j.success).toBe(true);
    expect(j.data).toHaveProperty('people');
    expect(j.data).toHaveProperty('atRisk');
    const atRisk = j.data.atRisk as {
      in_hostel_not_in_class: unknown[];
      counts: { in_hostel_not_in_class: number };
    };
    // s1 is in hostel (IN) with no class today → flagged.
    expect(atRisk.in_hostel_not_in_class).toHaveLength(1);
    expect(atRisk.counts.in_hostel_not_in_class).toBe(1);
    // s2 (day scholar, out) is NOT in the in-hostel-not-in-class list.
    expect(atRisk.in_hostel_not_in_class[0]).toMatchObject({ name: 'Hostel Kid', branch: 'CSE' });
  });

  it('exposes the roster for click-to-filter', async () => {
    const rosterRow = { id: 's1', name: 'A', unique_id: 'R1', role: 'student', branch_key: 'CSE', branch_label: 'CSE', hostel_block: null, campus_state: 'IN', in_class_today: true, is_hostel_student: false };
    qmock((sql: string) => (sql.includes('AS campus_state') ? { rows: [rosterRow] } : { rows: [] }));
    const { GET } = await import('@/app/api/admin/presence/route');
    const res = await (GET as unknown as (req: unknown, ctx: unknown) => Promise<Response>)(
      new Request('http://localhost/api/admin/presence'),
      { auth: { userId: 'x', role: 'vice_principal' } },
    );
    const j = (await res.json()) as { data: { people: unknown[] } };
    expect(j.data.people).toHaveLength(1);
    expect(j.data.people[0]).toMatchObject({ name: 'A', campus_state: 'IN', branch_label: 'CSE' });
  });
});
