// tests/gate/routes/branch-regulation-catalog.test.ts
// Route-logic tests for the multi-branch / multi-regulation catalog layer:
//   GET/POST /api/admin/branches
//   POST /api/admin/regulations/clone
//   PATCH /api/admin/branch-regulation-bindings/:branch/:reg/window
//
// All persistence + outbox is mocked; assertions cover validation,
// happy-path shape, and error mapping.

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
      impl(req, {
        auth: { userId: 'admin-uuid', role: 'admin' },
      }),
}));

import { query } from '@/lib/postgres';
import { withOutboxTransaction } from '@/lib/kernel/outbox';

function makeReq(pathname: string, init?: RequestInit): Request {
  const req = new Request(`http://localhost${pathname}`, init);
  return Object.defineProperty(req, 'nextUrl', {
    value: new URL(`http://localhost${pathname}`),
  }) as Request;
}

async function json(res: Response): Promise<{ success: boolean; data?: unknown; error?: string; message?: string }> {
  return res.json() as Promise<{ success: boolean; data?: unknown; error?: string; message?: string }>;
}

// ── GET /api/admin/branches ─────────────────────────────────────────────────
import { GET as getBranches, POST as postBranches } from '@/app/api/admin/branches/route';

describe('GET /api/admin/branches', () => {
  beforeEach(() => jest.resetAllMocks());

  it('returns the branch list from the catalog', async () => {
    (query as unknown as jest.Mock).mockResolvedValue({
      rows: [
        {
          code: 'CSE', short_name: 'CSE', full_name: 'Computer Science',
          program_code: 'B.Tech.', default_sections: ['A', 'B'],
          assignment_mode: 'AUTO', auto_show_on_pages: true,
          linked_regulation_codes: ['JJR23'], is_active: true,
        },
      ],
    });
    const res = await getBranches(makeReq('/api/admin/branches'));
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(j.data).toHaveProperty('branches');
    expect((j.data as { branches: unknown[] }).branches).toHaveLength(1);
  });
});

describe('POST /api/admin/branches', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects when code + shortName are missing', async () => {
    const req = makeReq('/api/admin/branches', {
      method: 'POST',
      body: JSON.stringify({ code: 'CSE' }),
    });
    const res = await postBranches(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('creates a branch on success', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        return fn(fakeTx);
      }
    );
    const req = makeReq('/api/admin/branches', {
      method: 'POST',
      body: JSON.stringify({ code: 'csm', shortName: 'CSM', fullName: 'Computer Science & Math', defaultSections: ['A'], assignmentMode: 'AUTO' }),
    });
    const res = await postBranches(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toMatchObject({ code: 'CSM', status: 'created' });
  });
});

// ── POST /api/admin/regulations/clone ──────────────────────────────────────
import { POST as cloneRegulation } from '@/app/api/admin/regulations/clone/route';

describe('POST /api/admin/regulations/clone', () => {
  beforeEach(() => jest.resetAllMocks());

  it('rejects when source === new code', async () => {
    const req = makeReq('/api/admin/regulations/clone', {
      method: 'POST',
      body: JSON.stringify({ sourceRegulationCode: 'JJR23', newRegulationCode: 'JJR23', newEffectiveYear: 2027 }),
    });
    const res = await cloneRegulation(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('clones and returns DRAFT on success', async () => {
    (query as unknown as jest.Mock).mockResolvedValue({ rows: [{ ref: 'JJR28@1' }] });
    const req = makeReq('/api/admin/regulations/clone', {
      method: 'POST',
      body: JSON.stringify({ sourceRegulationCode: 'JJR23', newRegulationCode: 'JJR28', newEffectiveYear: 2027 }),
    });
    const res = await cloneRegulation(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toMatchObject({ clonedFrom: 'JJR23', status: 'DRAFT' });
  });
});

// ── PATCH /api/admin/branch-regulation-bindings/:b/:r/window ──────────────
import { PATCH as toggleBindingWindow } from '@/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route';

describe('PATCH /api/admin/branch-regulation-bindings/:b/:r/window', () => {
  beforeEach(() => jest.resetAllMocks());

  it('toggles an OPEN binding to CLOSED', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockImplementation(async (sql: string) => {
            if (sql.includes('SELECT')) return { rows: [{ allocation_window_status: 'OPEN' }] };
            return { rows: [] };
          }),
        };
        return fn(fakeTx);
      }
    );
    const req = makeReq('/api/admin/branch-regulation-bindings/CSE/JJR23/window', {
      method: 'PATCH',
    });
    const res = await toggleBindingWindow(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(j.data).toMatchObject({ allocationWindowStatus: 'CLOSED' });
  });

  it('returns 404 when the binding is missing', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return fn(fakeTx);
      }
    );
    const req = makeReq('/api/admin/branch-regulation-bindings/XXX/YYY/window', {
      method: 'PATCH',
    });
    const res = await toggleBindingWindow(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('BINDING_NOT_FOUND');
    expect(res.status).toBe(404);
  });
});
