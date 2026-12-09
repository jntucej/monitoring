// tests/gate/routes/curriculum-studio-routes.test.ts
// Route-logic tests for the pre-made curriculum studio endpoints:
//   POST /api/admin/curricula
//   POST /api/admin/curricula/parse-pdf
//   PATCH /api/admin/allocation-windows/:id/toggle
//   GET  /api/admin/allocation-windows
//   POST /api/admin/rosters/assign
//   POST /api/registrations/submit
//
// All persistence (postgres query / outbox / kernel) is mocked;
// assertions cover validation, happy-path shape, and error mapping.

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

// ── POST /api/admin/curricula ───────────────────────────────────────────────
import { POST as postCurricula } from '@/app/api/admin/curricula/route';

function makeReq(pathname: string, init?: RequestInit): Request {
  const req = new Request(`http://localhost${pathname}`, init);
  return Object.defineProperty(req, 'nextUrl', {
    value: new URL(`http://localhost${pathname}`),
  }) as Request;
}

const adminAuth = { auth: { userId: 'admin-uuid', role: 'admin' } };

async function json(res: Response): Promise<{ success: boolean; data?: unknown; error?: string; message?: string }> {
  return res.json() as Promise<{ success: boolean; data?: unknown; error?: string; message?: string }>;
}

describe('POST /api/admin/curricula', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejects when required fields are missing', async () => {
    const req = makeReq('/api/admin/curricula', {
      method: 'POST',
      body: JSON.stringify({ academicYear: '2026-27' }),
    });
    const res = await postCurricula(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('creates a curriculum + window on success', async () => {
    // Mock withOutboxTransaction to return the kernel's result.
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        // Simulate the kernel calling the section upsert + offering inserts + window insert.
        // For the test we just call fn with a fake tx.
        const fakeTx = {
          query: jest.fn().mockResolvedValue({
            rows: [{ section_id: 'sec-1', window_id: 'win-1' }],
          }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/curricula', {
      method: 'POST',
      body: JSON.stringify({
        academicYear: '2026-27',
        regulation: 'JJR23',
        branchCode: 'CSE',
        subjectsText: 'CS501PC | Design & Analysis of Algorithms | THEORY | 3.0 | true | Core\nCS502PC | Operating Systems | THEORY | 3.0 | true | Core',
      }),
    });
    const res = await postCurricula(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toHaveProperty('windowId');
    expect(j.data).toHaveProperty('subjectCount', 2);
  });
});

// ── PATCH /api/admin/allocation-windows/:id/toggle ────────────────────────
import { PATCH as toggleWindow } from '@/app/api/admin/allocation-windows/[id]/toggle/route';

describe('PATCH /api/admin/allocation-windows/:id/toggle', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('toggles an OPEN window to CLOSED', async () => {
    (query as unknown as jest.Mock).mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT status')) return { rows: [{ status: 'OPEN' }] };
      if (sql.includes('UPDATE')) return { rows: [] };
      return { rows: [] };
    });
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockImplementation(async (sql: string) => {
            if (sql.includes('SELECT status')) return { rows: [{ status: 'OPEN' }] };
            return { rows: [] };
          }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/allocation-windows/win-abc/toggle', {
      method: 'PATCH',
    });
    const res = await toggleWindow(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(j.data).toMatchObject({ status: 'CLOSED' });
  });

  it('returns 404 for a missing window', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockResolvedValue({ rows: [] }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/allocation-windows/win-missing/toggle', {
      method: 'PATCH',
    });
    const res = await toggleWindow(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('WINDOW_NOT_FOUND');
    expect(res.status).toBe(404);
  });
});

// ── POST /api/admin/rosters/assign ─────────────────────────────────────────
import { POST as assignRoster } from '@/app/api/admin/rosters/assign/route';

describe('POST /api/admin/rosters/assign', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejects when required fields are missing', async () => {
    const req = makeReq('/api/admin/rosters/assign', {
      method: 'POST',
      body: JSON.stringify({ windowId: 'win-1' }),
    });
    const res = await assignRoster(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('binds a student to a window on success', async () => {
    (withOutboxTransaction as unknown as jest.Mock).mockImplementation(
      async (fn: (tx: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }) => Promise<unknown>) => {
        const fakeTx = {
          query: jest.fn().mockResolvedValue({ rows: [{ binding_id: 'bind-1' }] }),
        };
        return fn(fakeTx);
      }
    );

    const req = makeReq('/api/admin/rosters/assign', {
      method: 'POST',
      body: JSON.stringify({
        windowId: 'win-1',
        studentId: 'stu-1',
        htNo: '23j41a0504',
        name: 'Test Student',
        cgpa: 8.5,
      }),
    });
    const res = await assignRoster(req);
    const j = await json(res);
    expect(j.success).toBe(true);
    expect(res.status).toBe(201);
    expect(j.data).toMatchObject({
      windowId: 'win-1',
      studentId: 'stu-1',
      htNo: '23J41A0504', // upper-cased
      status: 'ROSTER_READY',
    });
  });
});

// ── POST /api/registrations/submit ─────────────────────────────────────────
import { POST as submitRegistration } from '@/app/api/registrations/submit/route';

describe('POST /api/registrations/submit', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('rejects when required fields are missing', async () => {
    const req = makeReq('/api/registrations/submit', {
      method: 'POST',
      body: JSON.stringify({ studentId: 'stu-1' }),
    });
    const res = await submitRegistration(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('VALIDATION');
    expect(res.status).toBe(400);
  });

  it('maps 409 when the window is closed', async () => {
    (query as unknown as jest.Mock).mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT status')) {
        return { rows: [{ status: 'CLOSED', curriculum_section_id: 'sec-1', cohort_label: 'Cohort A' }] };
      }
      return { rows: [] };
    });

    const req = makeReq('/api/registrations/submit', {
      method: 'POST',
      body: JSON.stringify({
        studentId: 'stu-1',
        htNo: '23J41A0501',
        windowId: 'win-closed',
        selectedCodes: ['CS501PC'],
      }),
    });
    const res = await submitRegistration(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('ALLOCATION_WINDOW_CLOSED');
    expect(res.status).toBe(409);
  });

  it('maps 403 when the student is not on the roster', async () => {
    (query as unknown as jest.Mock).mockImplementation(async (sql: string) => {
      if (sql.includes('SELECT status')) {
        return { rows: [{ status: 'OPEN', curriculum_section_id: 'sec-1', cohort_label: 'Cohort A' }] };
      }
      if (sql.includes('SELECT binding_id')) {
        return { rows: [] }; // not on roster
      }
      return { rows: [] };
    });

    const req = makeReq('/api/registrations/submit', {
      method: 'POST',
      body: JSON.stringify({
        studentId: 'stu-1',
        htNo: '23J41A0501',
        windowId: 'win-open',
        selectedCodes: ['CS501PC'],
      }),
    });
    const res = await submitRegistration(req);
    const j = await json(res);
    expect(j.success).toBe(false);
    expect(j.error).toBe('NOT_ON_ROSTER');
    expect(res.status).toBe(403);
  });
});
