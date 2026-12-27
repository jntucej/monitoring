/**
 * tests/unit/outbox-replay-honesty.test.ts — P0 defect: outbox replay honesty.
 *
 * The pre-fix route:
 *   - swallowed UPDATE failures with `.catch(() => {})`,
 *   - returned `{ replayed: 1 }` unconditionally for mode=one even when the
 *     UPDATE matched 0 rows (event already replayed, wrong id, or not a
 *     DEAD_LETTER row),
 *   - had no step-up authorization and no audit record.
 *
 * These tests pin the corrected contract:
 *   - mode=one reports the ACTUAL affected-row count (0 when nothing matched),
 *   - mode=one does NOT claim success when 0 rows changed,
 *   - mode=all reports the ACTUAL count,
 *   - a DB failure is surfaced (500), not swallowed into a fake success,
 *   - the operation is audited with the initiating sysadmin,
 *   - the route declares step-up authorization.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const mockQuery = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
}));

const mockAddAudit = vi.fn();
vi.mock("@/lib/db", () => ({
  addAudit: (...args: unknown[]) => mockAddAudit(...args),
}));

// Capture the options passed to withMutationGuard so we can assert step-up + role.
// vi.hoisted runs before the vi.mock factories (which vitest hoists above this).
const { withMutationGuardCalls } = vi.hoisted(() => ({ withMutationGuardCalls: [] as unknown[][] }));
vi.mock("@/server/http/mutation-guard", () => ({
  withMutationGuard: (handler: unknown, opts: unknown) => {
    withMutationGuardCalls.push([handler, opts]);
    return handler;
  },
}));

import { POST } from "@/app/api/sysadmin/outbox/replay/route";

const SYSADMIN = { userId: "11111111-1111-4111-8111-111111111111", role: "sysadmin" };

function replayReq(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/sysadmin/outbox/replay", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function ctxFor(role = "sysadmin") {
  return { auth: { userId: SYSADMIN.userId, role } } as never;
}

/** The UPDATE call the route makes against domain_outbox. */
function updateCalls(): unknown[][] {
  return mockQuery.mock.calls.filter(
    (c) => typeof c[0] === "string" && /UPDATE\s+public\.domain_outbox/i.test(c[0] as string),
  );
}

beforeEach(() => {
  mockQuery.mockReset();
  mockAddAudit.mockReset();
  mockAddAudit.mockResolvedValue(undefined);
});

describe("POST /api/sysadmin/outbox/replay — mode=one honesty", () => {
  it("reports the actual affected-row count when an event was replayed", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 1 });
    const res = await POST(replayReq({ mode: "one", outboxId: "ob-1" }), ctxFor());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.replayed).toBe(1);
  });

  it("does NOT claim success when 0 rows matched (event not replayed)", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const res = await POST(replayReq({ mode: "one", outboxId: "ob-missing" }), ctxFor());
    const body = await res.json();
    // Must not report a replay that did not happen.
    expect(body.data.replayed).toBe(0);
    expect(body.data.replayed).not.toBe(1);
  });

  it("surfaces a DB failure as a 500 instead of swallowing it", async () => {
    mockQuery.mockRejectedValue(new Error("connection reset"));
    const res = await POST(replayReq({ mode: "one", outboxId: "ob-1" }), ctxFor());
    // The route must not return a fake 200 {replayed:1} when the UPDATE threw.
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
  });

  it("audits the replay with the initiating sysadmin", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 1 });
    await POST(replayReq({ mode: "one", outboxId: "ob-1" }), ctxFor());
    expect(mockAddAudit, "replay must be audited").toHaveBeenCalled();
    const entry = mockAddAudit.mock.calls[0][0] as { userId?: string; action?: string };
    expect(entry.userId).toBe(SYSADMIN.userId);
    expect(typeof entry.action).toBe("string");
    expect((entry.action as string).length).toBeGreaterThan(0);
  });
});

describe("POST /api/sysadmin/outbox/replay — mode=all honesty", () => {
  it("reports the actual number of replayed events", async () => {
    mockQuery.mockResolvedValue({ rows: [{ 1: 1 }, { 1: 1 }, { 1: 1 }], rowCount: 3 });
    const res = await POST(replayReq({ mode: "all" }), ctxFor());
    const body = await res.json();
    expect(body.data.replayed).toBe(3);
  });

  it("reports 0 when there are no DEAD_LETTER events", async () => {
    mockQuery.mockResolvedValue({ rows: [], rowCount: 0 });
    const res = await POST(replayReq({ mode: "all" }), ctxFor());
    const body = await res.json();
    expect(body.data.replayed).toBe(0);
  });
});

describe("POST /api/sysadmin/outbox/replay — guard configuration", () => {
  it("requires step-up authorization (state-changing DB mutation)", () => {
    const lastCall = withMutationGuardCalls[withMutationGuardCalls.length - 1];
    const opts = lastCall?.[1] as { requiresStepUp?: boolean; requiredRole?: unknown } | undefined;
    expect(opts, "withMutationGuard must be configured").toBeTruthy();
    expect(opts!.requiresStepUp, "replay must require step-up").toBe(true);
    expect(opts!.requiredRole).toEqual(["sysadmin"]);
  });

  it("route source declares requiresStepUp and audits the operation", () => {
    const src = readFileSync(
      resolve(__dirname, "../../src/app/api/sysadmin/outbox/replay/route.ts"),
      "utf8",
    );
    expect(src).toMatch(/requiresStepUp\s*:\s*true/);
    expect(src).toMatch(/addAudit/);
    // The swallowed-error anti-pattern must be gone.
    expect(src).not.toMatch(/\.catch\(\(\)\s*=>\s*\{\s*\}\)/);
  });
});