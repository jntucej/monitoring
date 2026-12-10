// tests/gate/routes/auto-assign-apply.test.ts
// Route-logic tests for POST /api/admin/auto-assign/apply — the rule-matcher
// that creates class_sections + course_offerings + allocation windows for a
// branch×regulation×scope cohort.

jest.mock('@/lib/postgres', () => ({
  query: jest.fn(),
}));
jest.mock('@/lib/kernel/outbox', () => ({
  withOutboxTransaction: jest.fn(),
}));
jest.mock('@/app/api/config/catalog/route', () => ({
  bumpCatalogCache: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/lib/api-chain', () => ({
  withApiChain:
    (impl: (req: unknown, ctx: { auth: unknown }) => Promise<Response>) =>
    async (req: unknown) =>
      impl(req, { auth: { userId: 'admin-uuid', role: 'admin' } }),
}));

import { withOutboxTransaction } from '@/lib/kernel/outbox';

function makeReq(pathname: string, init?: RequestInit): Request {
  const req = new Request(`http://localhost${pathname}`, init);
  return Object.defineProperty(req, 'nextUrl', {
    value: new URL(`http://localhost${pathname}`),
  }) as Request;
}

async function json(res: Response): Promise<{ success: boolean; data?: unknown; error?: string }> {
  return res.json() as Promise<{ success: boolean; data?: unknown; error?: string }>;
}

import { POST as applyAutoAssign } from '@/app/api/admin/auto-assign/apply/route';

describe('POST /api/admin/auto-assign/apply', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects when required fields are missing', async () => {
    const req = makeReq('/api/admin/auto-assign/apply', {
      method: 'POST',
      body: JSON.stringify({ branchCode: 'CSE' }),
    });
    const res = await applyAutoAssign(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('rejects when no subjects are provided', async () => {
    const req = makeReq('/api/admin/auto-assign/apply', {
      method: 'POST',
      body: JSON.stringify({
        branchCode: 'CSE',
        regulationCode: 'JJR23',
        academicYear: '2026-27',
      }),
    });
    const res = await applyAutoAssign(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('applies the binding on success', async () => {
    // The engine runs inside withOutboxTransaction; mock it to call the fn
    // with a fake tx that returns one section + the binding row.
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockImplementation(async (sql: string) => {
            if (sql.includes('INSERT INTO public.class_sections')) {
              return { rows: [{ section_id: 'sec-1' }] };
            }
            if (sql.includes('INSERT INTO public.allocation_windows')) {
              return { rows: [{ window_id: 'win-1' }] };
            }
            if (sql.includes('INSERT INTO public.branch_regulation_bindings')) {
              return { rows: [{ binding_id: 'bind-1' }] };
            }
            return { rows: [] };
          }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/auto-assign/apply', {
      method: 'POST',
      body: JSON.stringify({
        branchCode: 'cse',
        regulationCode: 'jjr23',
        scopeMode: 'SINGLE_BRANCH',
        yearOfStudy: 2,
        semesterNo: 3,
        academicYear: '2026-27',
        subjects: [
          { code: 'CS501PC', name: 'Core 1', type: 'THEORY', credits: 3.0, preselected: true },
        ],
      }),
    });
    const res = await applyAutoAssign(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toMatchObject({
      bindingId: 'bind-1',
      status: 'APPLIED',
    });
    // SINGLE_BRANCH → sections A + B → 2 sections.
    expect((j.data as { sectionsCreated: string[] }).sectionsCreated).toHaveLength(2);
  });
});
