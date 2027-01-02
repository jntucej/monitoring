/**
 * tests/unit/sysadmin-self-improvement-route.test.ts — the closed learning
 * loop that turns real agent abstentions into confirmed institutional memory.
 *
 * Contract under test:
 *   - GET reads live gaps (class_knowledge_clusters OPEN), confirmed_knowledge
 *     promotions, abstention state counts, the auto_agent_loop kill switch,
 *     runtime knobs and outbox loop events. Every section degrades to an
 *     explicit error flag — never fabricated counts.
 *   - POST promote: OPEN gap -> confirmed_knowledge row + cluster CONFIRMED +
 *     matching abstentions PROMOTED + deadline watches resolved + KB_CONFIRMED
 *     outbox event + audit trail. Already-closed gaps 409; unknown 404.
 *   - POST dismiss: OPEN gap -> DISMISSED without writing confirmed knowledge.
 *   - Both routes are gated to sysadmin + admin (withApiChain requiredRole).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockQuery = vi.fn();
const mockWithTransaction = vi.fn();
vi.mock("@/lib/postgres", () => ({
  query: (...args: unknown[]) => mockQuery(...args),
  withTransaction: (...args: unknown[]) => mockWithTransaction(...args),
}));
vi.mock("@/lib/log", () => ({ log: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
const mockAudit = vi.fn();
vi.mock("@/middleware/entityAuthorization", () => ({
  recordMutationAudit: (...args: unknown[]) => mockAudit(...args),
}));

const chainCapture = vi.hoisted(() => ({ routes: new Map<string, Record<string, unknown>>() }));
vi.mock("@/lib/api-chain", () => ({
  withApiChain: (handler: unknown, options: Record<string, unknown>) => {
    chainCapture.routes.set(String(options.route), options);
    return handler;
  },
}));

import { GET, POST } from "@/app/api/sysadmin/self-improvement/route";

const ctx = { auth: { userId: "u-1", role: "sysadmin" } } as never;

function getReq() {
  return new NextRequest("http://x/api/sysadmin/self-improvement");
}

function postReq(body: unknown) {
  return new NextRequest("http://x/api/sysadmin/self-improvement", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function mockGetSections(opts: {
  gaps?: { rows: unknown[] } | Error;
  promotions?: { rows: unknown[] } | Error;
  confirmed?: { rows: unknown[] } | Error;
  abstentions?: { rows: unknown[] } | Error;
  control?: { rows: unknown[] } | Error;
  knobs?: { rows: unknown[] } | Error;
  outbox?: { rows: unknown[] } | Error;
}) {
  mockQuery.mockImplementation((sql: string) => {
    const s = String(sql);
    const pick = (v: { rows: unknown[] } | Error | undefined) => {
      if (v === undefined) return Promise.resolve({ rows: [], rowCount: 0 });
      if (v instanceof Error) return Promise.reject(v);
      return Promise.resolve({ rows: v.rows, rowCount: v.rows.length });
    };
    if (/FROM public\.class_knowledge_clusters/i.test(s)) return pick(opts.gaps);
    if (/FROM public\.confirmed_knowledge\s+ORDER BY/i.test(s)) return pick(opts.promotions);
    if (/COUNT\(\*\).*FROM public\.confirmed_knowledge/is.test(s)) return pick(opts.confirmed);
    if (/FROM public\.agent_abstentions/i.test(s)) return pick(opts.abstentions);
    if (/FROM public\.automation_controls/i.test(s)) return pick(opts.control);
    if (/FROM public\.runtime_profiles/i.test(s)) return pick(opts.knobs);
    if (/FROM public\.domain_outbox/i.test(s)) return pick(opts.outbox);
    return Promise.resolve({ rows: [], rowCount: 0 });
  });
}

type TxCall = { sql: string; params: unknown[] };

function mockTx(handler: (sql: string, params: unknown[]) => { rows?: unknown[]; rowCount?: number } | undefined) {
  const calls: TxCall[] = [];
  mockWithTransaction.mockImplementation(async (cb: (client: unknown) => Promise<unknown>) => {
    const client = {
      query: async (sql: string, params: unknown[] = []) => {
        calls.push({ sql, params });
        const res = handler(sql, params) ?? { rows: [], rowCount: 0 };
        return { rows: res.rows ?? [], rowCount: res.rowCount ?? (res.rows?.length ?? 0) };
      },
    };
    return cb(client);
  });
  return calls;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/sysadmin/self-improvement", () => {
  it("returns live gaps, promotions, confirmed counts, abstention states, loop switch + knobs and outbox counts", async () => {
    mockGetSections({
      gaps: {
        rows: [
          {
            id: "g1",
            topic: "hostel wifi",
            question: "How to connect to hostel wifi?",
            abstention_count: 4,
            status: "OPEN",
            section_tag: "A",
            sample_questions: ["wifi?"],
            created_at: "2027-01-01T00:00:00Z",
          },
        ],
      },
      promotions: {
        rows: [
          {
            id: "k1",
            question_pattern: "wifi?",
            answer_text: "Use CEJ-WIFI",
            topic: "hostel",
            source_kind: "faculty_confirmation",
            source_ref: "gap-g0",
            confirmed_by_role: "sysadmin",
            created_at: "2027-01-02T00:00:00Z",
          },
        ],
      },
      confirmed: { rows: [{ total: 12, last_7d: 3 }] },
      abstentions: { rows: [{ open: 5, clustered: 2, promoted: 7, dismissed: 1 }] },
      control: { rows: [{ enabled: false, reason: "default-OFF", disabled_at: null }] },
      knobs: {
        rows: [
          {
            version: 1,
            config_json: {
              abstention_cluster_min_count: 3,
              abstention_cosine_threshold: 0.15,
              llm_circuit_fail_sec: 60,
              llm_half_open_probe_sec: 30,
            },
          },
        ],
      },
      outbox: {
        rows: [
          {
            gap_pending: 1,
            gap_sent: 4,
            gap_dead: 0,
            kb_pending: 0,
            kb_sent: 9,
            kb_dead: 0,
          },
        ],
      },
    });

    const res = await GET(getReq(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.gaps).toHaveLength(1);
    expect(body.data.promotions[0].id).toBe("k1");
    expect(body.data.confirmed).toEqual({ total: 12, last7d: 3 });
    expect(body.data.abstentions).toEqual({ open: 5, clustered: 2, promoted: 7, dismissed: 1 });
    expect(body.data.loop.enabled).toBe(false);
    expect(body.data.loop.effectiveEnabled).toBe(false);
    expect(body.data.loop.controlReason).toBe("default-OFF");
    expect(body.data.loop.knobs).toEqual({
      minCount: 3,
      cosineThreshold: 0.15,
      circuitFailSec: 60,
      halfOpenProbeSec: 30,
    });
    expect(body.data.outbox.gapCards).toEqual({ pending: 1, sent: 4, dead: 0 });
    expect(body.data.outbox.kbConfirmed).toEqual({ pending: 0, sent: 9, dead: 0 });
    expect(body.data.meta.errors).toBeUndefined();
  });

  it("treats a missing kill-switch row as unknown but fail-closed (never fabricated enabled)", async () => {
    mockGetSections({
      gaps: { rows: [] },
      promotions: { rows: [] },
      confirmed: { rows: [{ total: 0, last_7d: 0 }] },
      abstentions: { rows: [{ open: 0, clustered: 0, promoted: 0, dismissed: 0 }] },
      control: { rows: [] },
      knobs: { rows: [] },
      outbox: { rows: [] },
    });
    const res = await GET(getReq(), ctx);
    const body = await res.json();
    expect(body.data.loop.enabled).toBeNull();
    expect(body.data.loop.effectiveEnabled).toBe(false);
    expect(body.data.loop.knobs).toBeNull();
  });

  it("degrades a failing section to an error flag instead of fabricated data", async () => {
    mockGetSections({
      gaps: new Error("db timeout"),
      promotions: { rows: [] },
      confirmed: { rows: [{ total: 2, last_7d: 0 }] },
      abstentions: { rows: [{ open: 0, clustered: 0, promoted: 0, dismissed: 0 }] },
      control: { rows: [{ enabled: true, reason: null, disabled_at: null }] },
      knobs: { rows: [] },
      outbox: { rows: [] },
    });
    const res = await GET(getReq(), ctx);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.gaps).toEqual([]);
    expect(body.data.meta.errors.gaps).toMatch(/db timeout/);
    expect(body.data.confirmed.total).toBe(2);
  });

  it("is gated to sysadmin + admin", () => {
    const opts = chainCapture.routes.get("/api/sysadmin/self-improvement");
    expect(opts?.requiredRole).toEqual(["sysadmin", "admin"]);
  });
});

describe("POST /api/sysadmin/self-improvement", () => {
  it("promotes an OPEN gap into confirmed_knowledge and closes the loop transactionally", async () => {
    const calls = mockTx((sql) => {
      if (/FROM public\.class_knowledge_clusters\s+WHERE id = \$1/i.test(sql) && /FOR UPDATE/i.test(sql)) {
        return {
          rows: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              class_id: "22222222-2222-4222-8222-222222222222",
              subject_code: "CS301",
              topic: "how do i get my hall ticket",
              question: "How do I get my hall ticket?",
              status: "OPEN",
            },
          ],
        };
      }
      if (/INSERT INTO public\.confirmed_knowledge/i.test(sql)) {
        return { rows: [{ id: "ck-1", topic: "academic" }] };
      }
      if (/UPDATE public\.deadline_watches/i.test(sql)) return { rowCount: 2 };
      if (/UPDATE public\.agent_abstentions/i.test(sql)) return { rowCount: 3 };
      if (/UPDATE public\.class_knowledge_clusters/i.test(sql)) return { rowCount: 1 };
      if (/INSERT INTO public\.domain_outbox/i.test(sql)) return { rowCount: 1 };
      return { rows: [], rowCount: 0 };
    });

    const res = await POST(
      postReq({
        action: "promote",
        clusterId: "11111111-1111-4111-8111-111111111111",
        answer: "Download it from the exam portal after fee clearance.",
        topic: "exam",
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.data.promoted).toBe(true);
    expect(body.data.confirmedKnowledgeId).toBe("ck-1");
    expect(body.data.abstentionsPromoted).toBe(3);
    expect(body.data.watchesResolved).toBe(2);
    expect(body.data.outboxEvent).toBe("KB_CONFIRMED");

    const insert = calls.find((c) => /INSERT INTO public\.confirmed_knowledge/i.test(c.sql));
    expect(insert).toBeTruthy();
    expect(insert!.params).toContain("Download it from the exam portal after fee clearance.");
    expect(insert!.params).toContain("exam");
    expect(insert!.params).toContain("gap-11111111-1111-4111-8111-111111111111");
    expect(insert!.sql).toMatch(/faculty_confirmation/);

    const closeGap = calls.find((c) => /UPDATE public\.class_knowledge_clusters/i.test(c.sql));
    expect(closeGap!.sql).toMatch(/status = 'CONFIRMED'/);

    const abst = calls.find((c) => /UPDATE public\.agent_abstentions/i.test(c.sql));
    expect(abst!.sql).toMatch(/status = 'PROMOTED'/);

    const outbox = calls.find((c) => /INSERT INTO public\.domain_outbox/i.test(c.sql));
    expect(outbox!.sql).toMatch(/KB_CONFIRMED/);

    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: "u-1",
        action: "self_improvement.promote",
        resource: "class_knowledge_clusters",
        resourceId: "11111111-1111-4111-8111-111111111111",
      }),
    );
  });

  it("rejects promotion of an already-closed gap with 409", async () => {
    mockTx((sql) => {
      if (/FROM public\.class_knowledge_clusters/i.test(sql)) {
        return {
          rows: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              topic: "x",
              question: "Q",
              status: "CONFIRMED",
            },
          ],
        };
      }
      return undefined;
    });
    const res = await POST(
      postReq({
        action: "promote",
        clusterId: "11111111-1111-4111-8111-111111111111",
        answer: "A",
      }),
      ctx,
    );
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe("ALREADY_RESOLVED");
    expect(mockWithTransaction).toHaveBeenCalledTimes(1);
  });

  it("returns 404 for an unknown gap", async () => {
    mockTx(() => undefined);
    const res = await POST(
      postReq({
        action: "promote",
        clusterId: "11111111-1111-4111-8111-111111111111",
        answer: "A",
      }),
      ctx,
    );
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe("NOT_FOUND");
  });

  it("validates body before touching the database", async () => {
    const res = await POST(
      postReq({ action: "promote", clusterId: "11111111-1111-4111-8111-111111111111", answer: "   " }),
      ctx,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe("VALIDATION_ERROR");
    expect(mockWithTransaction).not.toHaveBeenCalled();
  });

  it("dismisses an OPEN gap without writing confirmed knowledge", async () => {
    const calls = mockTx((sql) => {
      if (/FROM public\.class_knowledge_clusters/i.test(sql)) {
        return {
          rows: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              topic: "x",
              question: "Q",
              status: "OPEN",
            },
          ],
        };
      }
      if (/UPDATE public\.class_knowledge_clusters/i.test(sql)) return { rowCount: 1 };
      if (/UPDATE public\.agent_abstentions/i.test(sql)) return { rowCount: 1 };
      return undefined;
    });
    const res = await POST(
      postReq({
        action: "dismiss",
        clusterId: "11111111-1111-4111-8111-111111111111",
        reason: "out of scope duplicate",
      }),
      ctx,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.dismissed).toBe(true);
    expect(body.data.abstentionsDismissed).toBe(1);
    expect(calls.some((c) => /INSERT INTO public\.confirmed_knowledge/i.test(c.sql))).toBe(false);
    const update = calls.find((c) => /UPDATE public\.class_knowledge_clusters/i.test(c.sql));
    expect(update!.sql).toMatch(/status = 'DISMISSED'/);
    expect(mockAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: "self_improvement.dismiss" }),
    );
  });

  it("is gated to sysadmin + admin and keeps CSRF enforcement on", () => {
    const opts = chainCapture.routes.get("/api/sysadmin/self-improvement");
    expect(opts?.requiredRole).toEqual(["sysadmin", "admin"]);
    expect(opts?.csrf).not.toBe(false);
  });
});
