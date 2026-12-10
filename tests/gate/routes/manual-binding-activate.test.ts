// tests/gate/routes/manual-binding-activate.test.ts
// Route-logic tests for POST /api/admin/manual-binding/activate.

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
import { POST as activateManual } from '@/app/api/admin/manual-binding/activate/route';

function makeReq(pathname: string, init?: RequestInit): Request {
  const req = new Request(`http://localhost${pathname}`, init);
  return Object.defineProperty(req, 'nextUrl', {
    value: new URL(`http://localhost${pathname}`),
  }) as Request;
}

async function json(res: Response): Promise<{ success: boolean; data?: unknown; error?: string }> {
  return res.json() as Promise<{ success: boolean; data?: unknown; error?: string }>;
}

describe('POST /api/admin/manual-binding/activate', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects when assignedSections is missing', async () => {
    const req = makeReq('/api/admin/manual-binding/activate', {
      method: 'POST',
      body: JSON.stringify({ branchCode: 'CSE', regulationCode: 'JJR23' }),
    });
    const res = await activateManual(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('returns a dry-run PREVIEW without committing', async () => {
    const req = makeReq('/api/admin/manual-binding/activate?dryRun=1', {
      method: 'POST',
      body: JSON.stringify({
        branchCode: 'CSE',
        regulationCode: 'JJR23',
        assignedSections: ['A', 'B'],
        subjects: [
          { code: 'CS501PC', name: 'Core', type: 'THEORY', credits: 3.0, preselected: true },
        ],
      }),
    });
    const res = await activateManual(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(200);
    expect(j.data).toMatchObject({
      status: 'PREVIEW',
      sectionsCreated: 2,
      offeringsCreated: 2,
      windowsCreated: 2,
    });
  });

  it('activates the binding on commit', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockImplementation(async (sql: string) => {
            if (sql.includes('INSERT INTO public.class_sections')) return { rows: [{ section_id: 'sec-x' }] };
            return { rows: [] };
          }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/manual-binding/activate', {
      method: 'POST',
      body: JSON.stringify({
        branchCode: 'CSE',
        regulationCode: 'JJR23',
        assignedSections: ['A'],
        subjects: [{ code: 'CS501PC', name: 'Core', type: 'THEORY', credits: 3.0, preselected: true }],
      }),
    });
    const res = await activateManual(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toMatchObject({ status: 'ACTIVATED', sectionsCreated: 1 });
  });
});
