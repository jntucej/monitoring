// src/app/api/sysadmin/studio-context/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/sysadmin/studio-context — the Studio Context Engine.
//
// Read-only. Given a workspace + optional selected entity + a question, this
// route:
//   1. Resolves the caller's role server-side (never trusts the client).
//   2. Assembles a permission-aware, evidence-attributed context from real
//      authorized tables (manifests, verification runs, self-improvement,
//      knowledge graph, system state).
//   3. If an LLM key is configured, streams a grounded answer via
//      streamCompletion; otherwise it returns the deterministic
//      evidence-grounded fallback and labels it `mode: "deterministic"`.
//
// Security:
//   · sysadmin + admin only.
//   · Every source read goes through `query` with the caller's user id/role
//     set, so RLS applies — no cross-user / cross-role leakage.
//   · Retrieved content is serialized as data AFTER the system instruction
//     (see src/lib/studio/context.ts) with a hard "untrusted data" rule.
//   · The assistant performs no mutations and executes no tools.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import { RAG } from "@/lib/rag/config";
import { streamCompletion } from "@/lib/rag/llm";
import type { AuthContext } from "@/lib/authContext";
import {
  buildContext,
  assemblePrompt,
  deterministicAnswer,
  type ContextSourceInput,
  type StudioWorkspace,
} from "@/lib/studio/context";
import { makeEvidence, type Evidence } from "@/lib/studio/evidence";

const WorkspaceSchema = z.enum([
  "overview",
  "brainstorm",
  "architecture",
  "knowledge-graph",
  "control",
]);

const ContextBodySchema = z.object({
  workspace: WorkspaceSchema,
  question: z.string().trim().min(1).max(2000),
  selectedEntity: z.string().max(200).nullable().optional(),
  filters: z.record(z.string(), z.unknown()).optional(),
});

type ContextBody = z.infer<typeof ContextBodySchema>;

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Fetch one authorized source. Each returns a slice of rows + an availability
 * flag. A query failure marks the source unavailable (honest), never empty-as-
 * success. The caller's user id/role are set on every query (RLS).
 */
async function fetchSources(
  workspace: StudioWorkspace,
  selectedEntity: string | null,
  dbOpts: { currentUserId: string; currentRole: string }
): Promise<ContextSourceInput[]> {
  const t = nowIso();
  const out: ContextSourceInput[] = [];

  const safe = async (
    source: string,
    fn: () => Promise<{ data: unknown; count: number }>
  ) => {
    try {
      const { data, count } = await fn();
      out.push({
        source,
        provenance: source,
        data,
        available: true,
        timestamp: t,
        status: "source-derived",
        count,
      });
    } catch (err) {
      log.error({ msg: "sysadmin.studio_context.source.failed", source, err: String(err) });
      out.push({
        source,
        provenance: source,
        data: null,
        available: false,
        timestamp: t,
        status: "unavailable",
        count: 0,
      });
    }
  };

  switch (workspace) {
    case "overview": {
      await safe("agent_manifests", async () => {
        const { rows } = await query<{ agent_key: string; division: string; status: string }>(
          "SELECT agent_key, division, status FROM public.agent_manifests WHERE status = 'ACTIVE' LIMIT 100",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("missions", async () => {
        const { rows } = await query<{ id: string; task_type: string; status: string }>(
          "SELECT id::text, task_type, status FROM public.autopilot_tasks ORDER BY created_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("system_state", async () => {
        const { rows } = await query<{ pending: number; sent: number; dead_letter: number }>(
          `SELECT COUNT(*) FILTER (WHERE status='PENDING')::int AS pending,
                  COUNT(*) FILTER (WHERE status='SENT')::int AS sent,
                  COUNT(*) FILTER (WHERE status='DEAD_LETTER')::int AS dead_letter
             FROM public.domain_outbox`,
          [],
          dbOpts
        );
        const r = rows[0] ?? { pending: 0, sent: 0, dead_letter: 0 };
        return { data: { outbox: r }, count: 1 };
      });
      break;
    }

    case "brainstorm": {
      await safe("brainstorm_board", async () => {
        const { rows } = await query<{ version: number; nodes: unknown; edges: unknown }>(
          `SELECT version, nodes, edges FROM public.brainstorm_boards WHERE board_key = 'cejos-studio-default'`,
          [],
          dbOpts
        );
        const row = rows[0];
        return {
          data: row ? { version: row.version, nodeCount: Array.isArray(row.nodes) ? row.nodes.length : 0 } : null,
          count: row ? 1 : 0,
        };
      });
      await safe("agent_manifests", async () => {
        const { rows } = await query<{ agent_key: string; division: string; status: string }>(
          "SELECT agent_key, division, status FROM public.agent_manifests WHERE status = 'ACTIVE' LIMIT 100",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("knowledge_graph", async () => {
        const { rows } = await query<{ topic: string; question_pattern: string }>(
          "SELECT topic, LEFT(question_pattern,120) AS question_pattern FROM public.confirmed_knowledge WHERE effective_to IS NULL OR effective_to > NOW() ORDER BY created_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      break;
    }

    case "architecture": {
      await safe("agent_manifests", async () => {
        const { rows } = await query<{ agent_key: string; division: string; status: string; escalation_chain: unknown }>(
          "SELECT agent_key, division, status, escalation_chain FROM public.agent_manifests WHERE status = 'ACTIVE' LIMIT 100",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("system_state", async () => {
        const { rows } = await query<{ pending: number; dead_letter: number }>(
          `SELECT COUNT(*) FILTER (WHERE status='PENDING')::int AS pending,
                  COUNT(*) FILTER (WHERE status='DEAD_LETTER')::int AS dead_letter
             FROM public.domain_outbox`,
          [],
          dbOpts
        );
        const r = rows[0] ?? { pending: 0, dead_letter: 0 };
        return { data: { outbox: r }, count: 1 };
      });
      await safe("self_improvement", async () => {
        const { rows } = await query<{ id: string; topic: string; status: string }>(
          "SELECT id::text, topic, status FROM public.class_knowledge_clusters WHERE status = 'OPEN' LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      break;
    }

    case "knowledge-graph": {
      await safe("knowledge_graph", async () => {
        const { rows } = await query<{ topic: string; question_pattern: string; answer_text: string }>(
          "SELECT topic, LEFT(question_pattern,120) AS question_pattern, LEFT(answer_text,160) AS answer_text FROM public.confirmed_knowledge WHERE effective_to IS NULL OR effective_to > NOW() ORDER BY created_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("agent_abstentions", async () => {
        const { rows } = await query<{ id: string; normalized_query: string; status: string }>(
          "SELECT id::text, LEFT(normalized_query,120) AS normalized_query, status FROM public.agent_abstentions WHERE status IN ('OPEN','CLUSTERED') ORDER BY created_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("knowledge_edges", async () => {
        const { rows } = await query<{
          relationship: string;
          evidence_type: string;
          provenance: string | null;
          source_id: string;
          target_id: string;
        }>(
          "SELECT relationship, evidence_type, provenance, source_id, target_id FROM public.knowledge_edges ORDER BY updated_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      break;
    }

    case "control": {
      await safe("agent_manifests", async () => {
        const { rows } = await query<{ agent_key: string; division: string; status: string }>(
          "SELECT agent_key, division, status FROM public.agent_manifests WHERE status = 'ACTIVE' LIMIT 100",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("policy_verification_runs", async () => {
        const { rows } = await query<{ id: string; verdict: string; policy_table: string; started_at: string }>(
          "SELECT id::text, verdict, policy_table, started_at::text AS started_at FROM public.policy_verification_runs ORDER BY started_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("autopilot_waves", async () => {
        const { rows } = await query<{ id: string; task_id: string; status: string }>(
          "SELECT id::text, task_id::text AS task_id, status FROM public.autopilot_waves ORDER BY created_at DESC LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      await safe("omniroute_usage", async () => {
        const { rows } = await query<{ agent_key: string; total_cost_cents: number; call_count: number }>(
          "SELECT agent_key, total_cost_cents, call_count FROM public.omniroute_usage_ledger ORDER BY total_cost_cents DESC NULLS LAST LIMIT 50",
          [],
          dbOpts
        );
        return { data: rows, count: rows.length };
      });
      break;
    }
  }

  void selectedEntity; // Selection narrows prompt focus; not a query filter yet.
  return out;
}

async function implPost(
  _req: NextRequest,
  ctx: ApiChainContext<ContextBody, AuthContext>
): Promise<ReturnType<typeof ok> | ReturnType<typeof fail>> {
  const { workspace, question, selectedEntity, filters } = ctx.body;
  const auth = ctx.auth;
  const dbOpts = { currentUserId: auth.userId, currentRole: auth.role };

  const inputs = await fetchSources(workspace, selectedEntity ?? null, dbOpts);
  const context = buildContext(
    {
      workspace,
      selectedEntity: selectedEntity ?? null,
      filters: filters ?? {},
      role: auth.role,
      userId: auth.userId,
    },
    inputs
  );

  // Evidence metadata for the UI: one Evidence record per source.
  const evidence: Evidence<unknown>[] = context.sources.map((s) =>
    makeEvidence({
      value: s.data,
      source: s.source,
      dataTimestamp: null,
      retrievedAt: context.assembledAt,
      status: s.missing ? "unavailable" : s.status,
      provenance: s.provenance,
    })
  );

  const hasLlm = Boolean(RAG.llm.key);

  if (!hasLlm) {
    const det = deterministicAnswer({ context, question });
    return ok({
      mode: "deterministic",
      model: null,
      answer: det.answer,
      citations: det.citations,
      context,
      evidence,
      note: "RAG_LLM_API_KEY is not configured; this answer was computed from authorized board/state data only.",
    });
  }

  const { messages } = assemblePrompt({ context, question });

  let answer = "";
  try {
    for await (const delta of streamCompletion(messages)) {
      answer += delta;
    }
  } catch (err) {
    log.error({ msg: "sysadmin.studio_context.llm.failed", err: String(err) });
    // Honest fallback on transport failure — never a fabricated answer.
    const det = deterministicAnswer({ context, question });
    return ok({
      mode: "deterministic",
      model: RAG.llm.model,
      answer:
        `The configured LLM did not return an answer (${err instanceof Error ? err.message : "transport error"}).\n\n` +
        det.answer,
      citations: det.citations,
      context,
      evidence,
      note: "LLM transport failed; a deterministic, evidence-grounded fallback was returned instead. No answer was fabricated by the model.",
    });
  }

  if (!answer.trim()) {
    const det = deterministicAnswer({ context, question });
    return ok({
      mode: "deterministic",
      model: RAG.llm.model,
      answer: `The LLM returned an empty response.\n\n${det.answer}`,
      citations: det.citations,
      context,
      evidence,
      note: "Empty LLM response; deterministic fallback used.",
    });
  }

  return ok({
    mode: "llm",
    model: RAG.llm.model,
    answer: answer.trim(),
    citations: context.sources.filter((s) => !s.missing).map((s) => s.source),
    context,
    evidence,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/sysadmin/studio-context",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  bodySchema: ContextBodySchema,
  rateLimit: { keyPrefix: "sysadmin_studio_context", maxRequests: 30 },
});
