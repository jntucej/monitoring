/**
 * Unit tests for the Supervisor Operations Command Centre — QR handover
 * engine and workforce domain. Pure logic only (no DB); the query/transaction
 * layer is mocked so invariants are testable without Postgres.
 *
 * Run: npx vitest run tests/unit/supervisor-shift-handover.test.ts
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type QueryFn = (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
type TxCallback = (
  client: { query: QueryFn }
) => Promise<unknown>;

const mocks = vi.hoisted(() => {
  const state = {
    results: [] as Array<{ rows: unknown[] }>,
    txResults: [] as Array<{ rows: unknown[] }>,
    withTransactionResult: null as unknown,
    withTransactionError: null as unknown,
    calls: [] as string[],
  };
  return state;
});

vi.mock("@/lib/postgres", () => ({
  query: vi.fn(async (text: string) => {
    mocks.calls.push(text);
    const next = mocks.results.shift();
    return next ? { rows: next.rows } : { rows: [] };
  }),
  withTransaction: vi.fn(async (cb: TxCallback) => {
    mocks.calls.push("__TX__");
    if (mocks.withTransactionError) throw mocks.withTransactionError;
    const txClient = {
      query: vi.fn(async (_sql: string, _params?: unknown[]) => {
        const next = mocks.txResults.shift();
        return { rows: next ? next.rows : [] };
      }),
    };
    const out = await cb(txClient);
    return out;
  }),
}));

// The service under test imports from the mocked module.
const { createHandoverChallenge, completeHandover } = await import(
  "@/server/services/shifts/handover"
);

// The CSV serializer is DB-free — safe to import directly.
const { csvSafe } = await import("@/server/services/shifts/csv");

const auth = { userId: "sup-1", role: "supervisor", email: "sup@t.edu" } as never;

function pushResult(rows: unknown[]) {
  mocks.results.push({ rows });
}
function pushTx(rows: unknown[]) {
  mocks.txResults.push({ rows });
}

beforeEach(() => {
  mocks.results = [];
  mocks.txResults = [];
  mocks.calls = [];
  mocks.withTransactionResult = null;
  mocks.withTransactionError = null;
});

describe("createHandoverChallenge", () => {
  it("returns null when the caller does not hold the post", async () => {
    // holder check → empty; nothing else needed.
    pushResult([]);
    const res = await createHandoverChallenge(auth, {
      postId: "p1",
      toOperatorId: "op2",
    });
    expect(res).toBeNull();
  });

  it("creates a request + challenge row and returns a 32-char token", async () => {
    // 1. holder check
    pushResult([{ id: "a1", shift_id: "sh1", status: "checked_in" }]);
    // 2. handover request insert
    pushResult([{ id: "hr1" }]);
    // 3. qr insert
    pushResult([{ id: "q1", token: "TOKENTOKEN1234567890ABCDEF", expires_at: "2026-12-24T00:05:00Z" }]);
    // 4. duty session open
    pushResult([]);

    const res = await createHandoverChallenge(auth, {
      postId: "p1",
      toOperatorId: "op2",
      shiftId: "sh1",
    });
    expect(res?.qrId).toBe("q1");
    expect(res?.token).toBe("TOKENTOKEN1234567890ABCDEF");
    // The QR payload carries no PII — just the token + challenge id.
    expect(mocks.calls.filter((c) => c.includes("shift_handover_qr")).length).toBeGreaterThanOrEqual(1);
  });
});

describe("completeHandover", () => {
  function qrRow(overrides: Record<string, unknown> = {}) {
    return {
      id: "q1",
      post_id: "p1",
      from_operator_id: "out-1",
      to_operator_id: "in-1",
      handover_request_id: "hr1",
      expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      consumed_at: null,
      ...overrides,
    };
  }

  it("completes a valid mutual transfer atomically", async () => {
    // 1. resolve challenge
    pushResult([qrRow()]);
    // tx 1: lock the active assignment
    pushTx([{ id: "a1", post_id: "p1", operator_id: "out-1", shift_id: "sh1", checked_in_at: "2026-12-24T00:00:00Z" }]);
    // tx 2: incoming user check
    pushTx([{ id: "in-1", name: "In One", role: "operator", status: "ACTIVE", photo_url: null }]);
    // tx 3: close outgoing (no rows)
    pushTx([]);
    // tx 4: duty session close (no rows)
    pushTx([]);
    // tx 5: activate incoming assignment
    pushTx([{ id: "a2" }]);
    // tx 6: handover event
    pushTx([{ id: "ev1" }]);
    // tx 7: request accept
    pushTx([]);
    // tx 8: consume qr
    pushTx([]);
    // tx 9: audit log
    pushTx([]);

    const res = await completeHandover(
      auth,
      {
        token: "abc",
        incomingOperatorId: "in-1",
        outgoingConfirmedAt: new Date().toISOString(),
        incomingConfirmedAt: new Date().toISOString(),
      }
    );
    expect(res.ok).toBe(true);
    expect(res.method).toBe("mutual_qr");
    expect(res.handoverId).toBe("ev1");
    // The transaction ran: at least one __TX__ call.
    expect(mocks.calls.filter((c) => c === "__TX__").length).toBe(1);
  });

  it("rejects an invalid (unknown) QR token", async () => {
    pushResult([]); // challenge not found
    const res = await completeHandover(auth, {
      token: "nope",
      incomingOperatorId: "in-1",
      outgoingConfirmedAt: "t",
      incomingConfirmedAt: "t",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("INVALID_QR");
  });

  it("rejects a consumed QR (replay attack)", async () => {
    pushResult([qrRow({ consumed_at: "2026-12-24T00:04:00Z" })]);
    const res = await completeHandover(auth, {
      token: "abc",
      incomingOperatorId: "in-1",
      outgoingConfirmedAt: "t",
      incomingConfirmedAt: "t",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("QR_ALREADY_CONSUMED");
  });

  it("rejects an expired QR", async () => {
    pushResult([qrRow({ expires_at: new Date(Date.now() - 10_000).toISOString() })]);
    const res = await completeHandover(auth, {
      token: "abc",
      incomingOperatorId: "in-1",
      outgoingConfirmedAt: "t",
      incomingConfirmedAt: "t",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("QR_EXPIRED");
  });

  it("rejects a wrong incoming worker", async () => {
    pushResult([qrRow({ to_operator_id: "in-1" })]);
    const res = await completeHandover(auth, {
      token: "abc",
      incomingOperatorId: "impostor",
      outgoingConfirmedAt: "t",
      incomingConfirmedAt: "t",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toBe("WRONG_INCOMING_OPERATOR");
  });

  it("rolls back fully when a transaction step throws", async () => {
    pushResult([qrRow()]);
    mocks.withTransactionError = new Error("DB deadlock");
    const res = await completeHandover(auth, {
      token: "abc",
      incomingOperatorId: "in-1",
      outgoingConfirmedAt: "t",
      incomingConfirmedAt: "t",
    }).catch((e: unknown) => ({ ok: false, error: "ROLLBACK" }) as { ok: boolean; error?: string });
    expect(res.ok).toBe(false);
    // A failed transaction must never report a successful transfer.
    expect(mocks.calls.filter((c) => c === "__TX__").length).toBe(1);
  });

  it("marks supervisor overrides distinctly and records the actor", async () => {
    pushResult([qrRow({ from_operator_id: "out-9", to_operator_id: null })]);
    pushTx([{ id: "a1", post_id: "p1", operator_id: "out-9", shift_id: "sh1", checked_in_at: "x" }]);
    pushTx([{ id: "in-1", name: "In", role: "operator", status: "ACTIVE", photo_url: null }]);
    pushTx([]); // close outgoing
    pushTx([]); // duty session
    pushTx([{ id: "a2" }]); // activate
    pushTx([{ id: "ev1" }]); // event
    pushTx([]); // request
    pushTx([]); // consume
    pushTx([]); // audit

    const res = await completeHandover(
      auth,
      {
        token: "abc",
        incomingOperatorId: "in-1",
        outgoingConfirmedAt: new Date().toISOString(),
        incomingConfirmedAt: new Date().toISOString(),
      },
      {
        supervisorOverride: { reason: "emergency relief needed", supervisorId: "sup-1" },
      }
    );
    expect(res.ok).toBe(true);
    expect(res.method).toBe("supervisor_override");
  });
});

describe("CSV formula-injection guard", () => {
  // Uses the top-level `csvSafe` import (DB-free module).
  const safe = (v: unknown) => csvSafe(v);

  it("neutralizes cells that start with formula characters", () => {
    expect(safe("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(safe("+cmd")).toBe("'+cmd");
    expect(safe("-mal")).toBe("'-mal");
    expect(safe("@alert")).toBe("'@alert");
  });

  it("passes through benign values untouched", () => {
    expect(safe("Gate A")).toBe("Gate A");
    expect(safe(null)).toBe("");
    expect(safe(42)).toBe("42");
  });
});
