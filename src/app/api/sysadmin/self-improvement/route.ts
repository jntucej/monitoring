// src/app/api/sysadmin/self-improvement/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// The closed learning loop, read + write. This is NOT a mock console: every
// number comes from the real tables that the runtime already writes.
//
//   agent_abstentions        — what agents could not answer
//   class_knowledge_clusters — clustered Knowledge Gap Cards awaiting an answer
//   confirmed_knowledge      — answers promoted into institutional memory
//   deadline_watches         — SLA timers resolved when a gap is answered
//   domain_outbox            — KNOWLEDGE_GAP_CARD / KB_CONFIRMED loop events
//   automation_controls      — auto_agent_loop_enabled kill switch (fail-closed)
//   runtime_profiles         — clustering + circuit knobs (ACTIVE version)
//
// GET  /api/sysadmin/self-improvement — live loop status, gaps, promotions.
// POST /api/sysadmin/self-improvement — { action: "promote" | "dismiss" }
//   promote: OPEN gap → confirmed_knowledge + cluster CONFIRMED + matching
//            abstentions PROMOTED + deadline watches RESOLVED + KB_CONFIRMED
//            outbox event, all inside one transaction, then an audit row.
//   dismiss: OPEN gap → DISMISSED (no confirmed knowledge written) + audit.
//
// Honesty contract: each GET section degrades independently with meta.errors;
// a missing kill-switch row is reported as enabled=null (fail-closed), never
// as a fabricated "enabled". Mutations report only affected-row counts.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import type { QueryResultRow } from "pg";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const GAPS_CAP = 50;
const PROMOTIONS_CAP = 20;
const ANSWER_MAX = 4000;

const TOPICS = [
  "academic",
  "timetable",
  "exam",
  "hostel",
  "curfew",
  "campus",
  "policy",
] as const;

type Section =
  | "gaps"
  | "promotions"
  | "confirmed"
  | "abstentions"
  | "control"
  | "knobs"
  | "outbox";

async function safeQuery<T extends QueryResultRow>(
  section: Section,
  errors: Partial<Record<Section, string>>,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  try {
    const res = await query<T>(sql, params);
    return res.rows;
  } catch (err) {
    log.error({
      msg: "sysadmin.self_improvement.section.failed",
      section,
      err: String(err),
    });
    errors[section] = err instanceof Error ? err.message : String(err);
    return [];
  }
}

function parseJsonArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function readNumber(cfg: Record<string, unknown> | null, key: string): number | null {
  if (!cfg) return null;
  const v = cfg[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

async function implGet(_req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const errors: Partial<Record<Section, string>> = {};

  const [gapRows, promotionRows, confirmedRows, abstentionRows, controlRows, knobRows, outboxRows] =
    await Promise.all([
      safeQuery<{
        id: string;
        class_id: string | null;
        subject_code: string | null;
        section_tag: string | null;
        topic: string;
        question: string;
        sample_questions: unknown;
        abstention_count: number;
        status: string;
        created_at: string | null;
      }>(
        "gaps",
        errors,
        `SELECT id::text, class_id::text, subject_code, section_tag, topic, question,
                sample_questions, abstention_count, status, created_at::text
           FROM public.class_knowledge_clusters
          WHERE status = 'OPEN'
          ORDER BY abstention_count DESC, created_at DESC
          LIMIT ${GAPS_CAP}`,
      ),
      safeQuery<{
        id: string;
        question_pattern: string;
        answer_text: string;
        topic: string;
        class_id: string | null;
        subject_code: string | null;
        confirmed_by_role: string;
        source_kind: string;
        source_ref: string | null;
        created_at: string | null;
      }>(
        "promotions",
        errors,
        `SELECT id::text, question_pattern, LEFT(answer_text, 300) AS answer_text,
                topic, class_id, subject_code, confirmed_by_role, source_kind,
                source_ref, created_at::text
           FROM public.confirmed_knowledge
          ORDER BY created_at DESC
          LIMIT ${PROMOTIONS_CAP}`,
      ),
      safeQuery<{ total: number; last_7d: number }>(
        "confirmed",
        errors,
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS last_7d
           FROM public.confirmed_knowledge`,
      ),
      safeQuery<{ open: number; clustered: number; promoted: number; dismissed: number }>(
        "abstentions",
        errors,
        `SELECT COUNT(*) FILTER (WHERE status = 'OPEN')::int AS open,
                COUNT(*) FILTER (WHERE status = 'CLUSTERED')::int AS clustered,
                COUNT(*) FILTER (WHERE status = 'PROMOTED')::int AS promoted,
                COUNT(*) FILTER (WHERE status = 'DISMISSED')::int AS dismissed
           FROM public.agent_abstentions`,
      ),
      safeQuery<{ enabled: boolean; reason: string | null; disabled_at: string | null }>(
        "control",
        errors,
        `SELECT enabled, reason, disabled_at::text
           FROM public.automation_controls
          WHERE name = 'auto_agent_loop_enabled'
          LIMIT 1`,
      ),
      safeQuery<{ version: number; config_json: Record<string, unknown> | null }>(
        "knobs",
        errors,
        `SELECT version, config_json
           FROM public.runtime_profiles
          WHERE profile_key = 'campus_autonomy_defaults' AND status = 'ACTIVE'
          LIMIT 1`,
      ),
      safeQuery<{
        gap_pending: number;
        gap_sent: number;
        gap_dead: number;
        kb_pending: number;
        kb_sent: number;
        kb_dead: number;
      }>(
        "outbox",
        errors,
        `SELECT
           COUNT(*) FILTER (WHERE event_type = 'KNOWLEDGE_GAP_CARD' AND status = 'PENDING')::int AS gap_pending,
           COUNT(*) FILTER (WHERE event_type = 'KNOWLEDGE_GAP_CARD' AND status = 'SENT')::int AS gap_sent,
           COUNT(*) FILTER (WHERE event_type = 'KNOWLEDGE_GAP_CARD' AND status = 'DEAD_LETTER')::int AS gap_dead,
           COUNT(*) FILTER (WHERE event_type = 'KB_CONFIRMED' AND status = 'PENDING')::int AS kb_pending,
           COUNT(*) FILTER (WHERE event_type = 'KB_CONFIRMED' AND status = 'SENT')::int AS kb_sent,
           COUNT(*) FILTER (WHERE event_type = 'KB_CONFIRMED' AND status = 'DEAD_LETTER')::int AS kb_dead
         FROM public.domain_outbox
        WHERE event_type IN ('KNOWLEDGE_GAP_CARD', 'KB_CONFIRMED')`,
      ),
    ]);

  const control = controlRows[0];
  const knobRow = knobRows[0];
  const confirmed = confirmedRows[0];
  const abstentions = abstentionRows[0];
  const outbox = outboxRows[0];

  return ok({
    gaps: gapRows.map((g) => ({
      id: g.id,
      classId: g.class_id,
      subjectCode: g.subject_code,
      sectionTag: g.section_tag,
      topic: g.topic,
      question: g.question,
      sampleQuestions: parseJsonArray(g.sample_questions),
      abstentionCount: Number(g.abstention_count) || 0,
      status: g.status,
      createdAt: g.created_at,
    })),
    promotions: promotionRows.map((p) => ({
      id: p.id,
      questionPattern: p.question_pattern,
      answerText: p.answer_text,
      topic: p.topic,
      classId: p.class_id,
      subjectCode: p.subject_code,
      confirmedByRole: p.confirmed_by_role,
      sourceKind: p.source_kind,
      sourceRef: p.source_ref,
      createdAt: p.created_at,
    })),
    confirmed: {
      total: Number(confirmed?.total) || 0,
      last7d: Number(confirmed?.last_7d) || 0,
    },
    abstentions: {
      open: Number(abstentions?.open) || 0,
      clustered: Number(abstentions?.clustered) || 0,
      promoted: Number(abstentions?.promoted) || 0,
      dismissed: Number(abstentions?.dismissed) || 0,
    },
    loop: {
      enabled: control ? control.enabled === true : null,
      effectiveEnabled: control ? control.enabled === true : false,
      controlReason: control?.reason ?? null,
      disabledAt: control?.disabled_at ?? null,
      profileVersion: knobRow ? Number(knobRow.version) : null,
      knobs: knobRow
        ? {
            minCount: readNumber(knobRow.config_json, "abstention_cluster_min_count"),
            cosineThreshold: readNumber(knobRow.config_json, "abstention_cosine_threshold"),
            circuitFailSec: readNumber(knobRow.config_json, "llm_circuit_fail_sec"),
            halfOpenProbeSec: readNumber(knobRow.config_json, "llm_half_open_probe_sec"),
          }
        : null,
    },
    outbox: {
      gapCards: {
        pending: Number(outbox?.gap_pending) || 0,
        sent: Number(outbox?.gap_sent) || 0,
        dead: Number(outbox?.gap_dead) || 0,
      },
      kbConfirmed: {
        pending: Number(outbox?.kb_pending) || 0,
        sent: Number(outbox?.kb_sent) || 0,
        dead: Number(outbox?.kb_dead) || 0,
      },
    },
    meta: {
      as_of: new Date().toISOString(),
      source:
        "class_knowledge_clusters + confirmed_knowledge + agent_abstentions + automation_controls + runtime_profiles + domain_outbox",
      errors: Object.keys(errors).length > 0 ? errors : undefined,
    },
  });
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("promote"),
    clusterId: z.string().uuid(),
    answer: z.string().trim().min(1).max(ANSWER_MAX),
    topic: z.enum(TOPICS).optional(),
  }),
  z.object({
    action: z.literal("dismiss"),
    clusterId: z.string().uuid(),
    reason: z.string().trim().max(500).optional(),
  }),
]);

type ParsedBody = z.infer<typeof bodySchema>;

type TxOutcome =
  | {
      ok: true;
      action: "promote";
      confirmedKnowledgeId: string;
      confirmedTopic: string;
      abstentionsPromoted: number;
      watchesResolved: number;
      outboxEvent: string;
    }
  | {
      ok: true;
      action: "dismiss";
      abstentionsDismissed: number;
    }
  | { ok: false; status: number; code: string; message: string };

async function handlePromote(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> },
  auth: AuthContext,
  body: Extract<ParsedBody, { action: "promote" }>,
): Promise<TxOutcome> {
  const cl = await client.query(
    `SELECT id::text, class_id::text, subject_code, topic, question, status
       FROM public.class_knowledge_clusters
      WHERE id = $1::uuid
      FOR UPDATE`,
    [body.clusterId],
  );
  const cluster = cl.rows[0];
  if (!cluster) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Knowledge gap not found." };
  }
  if (cluster.status !== "OPEN") {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_RESOLVED",
      message: `Knowledge gap is already ${String(cluster.status)}.`,
    };
  }

  const topic = body.topic ?? "academic";
  const questionPattern = String(cluster.question ?? cluster.topic ?? "").trim();

  const inserted = await client.query(
    `INSERT INTO public.confirmed_knowledge
       (question_pattern, answer_text, topic, class_id, subject_code, persona,
        effective_from, confirmed_by, confirmed_by_role, source_kind, source_ref)
     VALUES ($1, $2, $3, $4, $5, 'all', NOW(), $6::uuid, $7, 'faculty_confirmation', $8)
     RETURNING id::text, topic`,
    [
      questionPattern,
      body.answer,
      topic,
      cluster.class_id ?? null,
      cluster.subject_code ?? null,
      auth.userId,
      auth.role,
      `gap-${body.clusterId}`,
    ],
  );
  const confirmedRow = inserted.rows[0] ?? {};

  await client.query(
    `UPDATE public.class_knowledge_clusters
        SET status = 'CONFIRMED', confirmed_at = NOW(), confirmed_by = $1::uuid
      WHERE id = $2::uuid AND status = 'OPEN'`,
    [auth.userId, body.clusterId],
  );

  const watches = await client.query(
    `UPDATE public.deadline_watches
        SET status = 'RESOLVED'
      WHERE entity_type = 'knowledge_cluster' AND entity_id = $1::uuid AND status = 'OPEN'`,
    [body.clusterId],
  );

  const abstentions = await client.query(
    `UPDATE public.agent_abstentions
        SET status = 'PROMOTED'
      WHERE cluster_id = $1::uuid AND status IN ('OPEN', 'CLUSTERED')`,
    [body.clusterId],
  );

  await client.query(
    `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
     VALUES ('KB_CONFIRMED', $1::jsonb, 'PENDING', $2)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [
      JSON.stringify({
        clusterId: body.clusterId,
        confirmedKnowledgeId: confirmedRow.id ?? null,
        source: "sysadmin_self_improvement",
        promotedBy: auth.userId,
      }),
      `kb-confirmed-${body.clusterId}`,
    ],
  );

  return {
    ok: true,
    action: "promote",
    confirmedKnowledgeId: String(confirmedRow.id ?? ""),
    confirmedTopic: String(confirmedRow.topic ?? topic),
    abstentionsPromoted: Number(abstentions.rowCount) || 0,
    watchesResolved: Number(watches.rowCount) || 0,
    outboxEvent: "KB_CONFIRMED",
  };
}

async function handleDismiss(
  client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }> },
  auth: AuthContext,
  body: Extract<ParsedBody, { action: "dismiss" }>,
): Promise<TxOutcome> {
  const cl = await client.query(
    `SELECT id::text, status
       FROM public.class_knowledge_clusters
      WHERE id = $1::uuid
      FOR UPDATE`,
    [body.clusterId],
  );
  const cluster = cl.rows[0];
  if (!cluster) {
    return { ok: false, status: 404, code: "NOT_FOUND", message: "Knowledge gap not found." };
  }
  if (cluster.status !== "OPEN") {
    return {
      ok: false,
      status: 409,
      code: "ALREADY_RESOLVED",
      message: `Knowledge gap is already ${String(cluster.status)}.`,
    };
  }

  await client.query(
    `UPDATE public.class_knowledge_clusters
        SET status = 'DISMISSED'
      WHERE id = $1::uuid AND status = 'OPEN'`,
    [body.clusterId],
  );
  const abstentions = await client.query(
    `UPDATE public.agent_abstentions
        SET status = 'DISMISSED'
      WHERE cluster_id = $1::uuid AND status IN ('OPEN', 'CLUSTERED')`,
    [body.clusterId],
  );

  // Dismissal is an audited human decision (reason kept in the audit row).
  void auth;
  return {
    ok: true,
    action: "dismiss",
    abstentionsDismissed: Number(abstentions.rowCount) || 0,
  };
}

async function implPost(req: NextRequest, ctx: ApiChainContext<unknown, AuthContext>) {
  const auth = ctx.auth;
  const raw = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) {
    return fail("VALIDATION_ERROR", "Validation failed.", 400, {
      fields: parsed.error.issues.map((issue) => ({
        path: issue.path.map(String).join(".") || "(root)",
        message: issue.message,
      })),
    });
  }
  const body = parsed.data;

  const outcome = await withTransaction(
    (client) =>
      body.action === "promote"
        ? handlePromote(client as never, auth, body)
        : handleDismiss(client as never, auth, body),
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  if (!outcome.ok) {
    return fail(outcome.code, outcome.message, outcome.status);
  }

  if (outcome.action === "promote") {
    await recordMutationAudit({
      actorId: auth.userId,
      roleContext: auth.role,
      action: "self_improvement.promote",
      resource: "class_knowledge_clusters",
      resourceId: body.clusterId,
      beforeState: { status: "OPEN" },
      afterState: {
        status: "CONFIRMED",
        confirmedKnowledgeId: outcome.confirmedKnowledgeId,
        topic: outcome.confirmedTopic,
        abstentionsPromoted: outcome.abstentionsPromoted,
        watchesResolved: outcome.watchesResolved,
        outboxEvent: outcome.outboxEvent,
      },
    });
    return ok({
      promoted: true,
      clusterId: body.clusterId,
      confirmedKnowledgeId: outcome.confirmedKnowledgeId,
      confirmedTopic: outcome.confirmedTopic,
      abstentionsPromoted: outcome.abstentionsPromoted,
      watchesResolved: outcome.watchesResolved,
      outboxEvent: outcome.outboxEvent,
    });
  }

  await recordMutationAudit({
    actorId: auth.userId,
    roleContext: auth.role,
    action: "self_improvement.dismiss",
    resource: "class_knowledge_clusters",
    resourceId: body.clusterId,
    beforeState: { status: "OPEN" },
    afterState: {
      status: "DISMISSED",
      reason: body.action === "dismiss" ? body.reason ?? null : null,
      abstentionsDismissed: outcome.abstentionsDismissed,
    },
  });
  return ok({
    dismissed: true,
    clusterId: body.clusterId,
    abstentionsDismissed: outcome.abstentionsDismissed,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/self-improvement",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "sysadmin_self_improvement_get", maxRequests: 120 },
});

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/self-improvement",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "sysadmin_self_improvement_post", maxRequests: 30 },
});
