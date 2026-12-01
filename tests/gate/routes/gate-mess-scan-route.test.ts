// tests/gate/routes/gate-mess-scan-route.test.ts
// Route-logic tests for POST /api/gate/scan/mess — the main-gate mess scanner.
// All persistence and crypto are mocked; the assertions cover payload
// routing, the active/eligible guards, and the verify-only response shape.

jest.mock('@/middleware/authorization', () => ({
  withAuthorization: (h: any) => h,
}));

jest.mock('@/lib/rate-limit', () => ({
  checkRateLimit: async () => ({
    limited: false,
    remaining: 10,
    resetTime: new Date(),
  }),
}));

jest.mock('@/server/http/trusted-headers', () => ({
  requireTrustedHeaders: () => null,
}));
jest.mock('@/lib/csrf', () => ({
  assertCsrf: () => null,
}));

jest.mock('@/lib/postgres', () => ({ query: jest.fn() }));

jest.mock('@/app/api/mess/_helpers', () => ({
  isMessEligible: (
    studentType: string | null,
    hostelBlock: string | null,
    currentEntryType?: string | null,
  ) => {
    if (currentEntryType === 'day_scholar') return false;
    if (currentEntryType === 'hosteller') return true;
    return studentType === 'HM' || studentType === 'HF' || !!hostelBlock;
  },
}));

jest.mock('@/lib/mess/totp', () => ({
  getDailySecret: jest.fn(),
  verifyQr: jest.fn(),
}));
jest.mock('@/lib/mess/scan', () => ({
  verifyAndRedeem: jest.fn(),
}));

import { POST } from '@/app/api/gate/scan/mess/route';
import { query } from '@/lib/postgres';
import { getDailySecret, verifyQr } from '@/lib/mess/totp';
import { verifyAndRedeem } from '@/lib/mess/scan';
import { NextRequest as ShimNextRequest } from '../helpers/next-server';

const mockQuery = query as jest.Mock;
const mockGetDailySecret = getDailySecret as jest.Mock;
const mockVerifyQr = verifyQr as jest.Mock;
const mockVerifyAndRedeem = verifyAndRedeem as jest.Mock;

const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
const SESSION_ID = '22222222-2222-4222-8222-222222222222';

function postReq(body: unknown) {
  return new ShimNextRequest('http://x/api/gate/scan/mess', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  }) as any;
}

const auth = {
  auth: { userId: 'OP-1', role: 'operator', gateId: '33333333-3333-4333-8333-333333333333' } as any,
};

function sessionRow(overrides: Record<string, unknown> = {}) {
  const now = Date.now();
  return {
    id: SESSION_ID,
    meal_date: new Date(now).toISOString().slice(0, 10),
    meal_type: 'LUNCH',
    window_opens_at: new Date(now - 3_600_000).toISOString(),
    window_closes_at: new Date(now + 3_600_000).toISOString(),
    is_active: true,
    ...overrides,
  };
}

function studentRow(overrides: Record<string, unknown> = {}) {
  return {
    id: STUDENT_ID,
    name: 'Asha Rao',
    unique_id: '24JJ1A0501',
    status: 'ACTIVE',
    student_type: 'HM',
    hostel_block: 'B1',
    current_entry_type: 'hosteller',
    has_details: true,
    ...overrides,
  };
}

function wireDb(options: {
  session?: ReturnType<typeof sessionRow> | null;
  student?: ReturnType<typeof studentRow> | null;
  lastCounter?: number;
} = {}) {
  const session = options.session === undefined ? sessionRow() : options.session;
  const student = options.student === undefined ? studentRow() : options.student;
  mockQuery.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM public.mess_days')) return { rows: session ? [session] : [] };
    if (sql.includes('student_details')) return { rows: student ? [student] : [] };
    if (sql.includes('mess_totp_state')) {
      return { rows: [{ last_counter: options.lastCounter ?? 0 }] };
    }
    return { rows: [] };
  });
}

const validQr = `MESS|${STUDENT_ID}|${SESSION_ID}|3|123456|deadbeef`;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetDailySecret.mockResolvedValue('secret-hex');
  mockVerifyQr.mockReturnValue({
    ok: true,
    studentId: STUDENT_ID,
    sessionId: SESSION_ID,
    counter: 3,
    totp: '123456',
  });
});

describe('POST /api/gate/scan/mess', () => {
  it('400s when qr is missing', async () => {
    const res = await POST(postReq({}), auth);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('MISSING_QR');
  });

  it('rejects non-mess tokens instead of scanning them as identity QRs', async () => {
    const res = await POST(postReq({ qr: '24JJ1A0501' }), auth);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('WRONG_TOKEN_TYPE');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('rejects a malformed MESS payload', async () => {
    const res = await POST(postReq({ qr: 'MESS|only|four|parts' }), auth);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('INVALID_QR');
  });

  it('403s when the scanned student is not ACTIVE', async () => {
    wireDb({ student: studentRow({ status: 'SUSPENDED' }) });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('ACCOUNT_INACTIVE');
    expect(mockVerifyQr).not.toHaveBeenCalled();
  });

  it('403s when the student is not mess-eligible', async () => {
    wireDb({ student: studentRow({ current_entry_type: 'day_scholar' }) });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('NOT_ELIGIBLE');
  });

  it('409s outside the meal window', async () => {
    const now = Date.now();
    wireDb({
      session: sessionRow({
        window_opens_at: new Date(now - 7_200_000).toISOString(),
        window_closes_at: new Date(now - 3_600_000).toISOString(),
      }),
    });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('OUTSIDE_WINDOW');
  });

  it('returns a verify-only verdict for a valid token', async () => {
    wireDb({ lastCounter: 0 });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.valid).toBe(true);
    expect(body.data.already_scanned).toBe(false);
    expect(body.data.counter).toBe(3);
    expect(body.data.student.roll).toBe('24JJ1A0501');
    expect(body.data.session.meal_type).toBe('LUNCH');
    expect(mockVerifyAndRedeem).not.toHaveBeenCalled();
  });

  it('flags a TOTP step that was already redeemed', async () => {
    wireDb({ lastCounter: 3 });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(200);
    expect((await res.json()).data.already_scanned).toBe(true);
  });

  it('400s when HMAC/TOTP verification fails', async () => {
    wireDb();
    mockVerifyQr.mockReturnValue({ ok: false, reason: 'tampered' });
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('INVALID_QR');
  });

  it('404s when the student has no daily mess secret', async () => {
    wireDb();
    mockGetDailySecret.mockResolvedValue(null);
    const res = await POST(postReq({ qr: validQr }), auth);
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('NOT_REGISTERED');
  });
});
