/**
 * POST /api/faculty/bridge/reply — publish an official answer to a clustered
 * Knowledge Gap Card and/or resolve a private-vault dispute.
 *
 * Body: {
 *   clusterId?   — knowledge_gap cluster to answer (posts [JJR23 · CSE-A · Official])
 *   disputeId?   — private vault dispute to resolve (class_doubt_escalations)
 *   body         — the official answer text
 *   postPublic   — whether to broadcast to the public class feed
 * }
 *
 * Guardrails (all server-side, never trusted from the client):
 *   - If the dispute's category is in catalog routing.privateOnlyCategories
 *     (condonation/medical/marks_dispute/disciplinary/fees), post_public
 *     MUST be false → 403 on any public broadcast attempt.
 *   - Knowledge-gap answers insert into confirmed_knowledge (+ RAG index)
 *     and resolve matching deadline_watches.
 *   - Outbox: BRIDGE_REPLY / KB_CONFIRMED events (transactional).
 */

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query, withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";

interface ReplyBody {
  clusterId?: string;
  disputeId?: string;
  body: string;
  postPublic?: boolean;
}

async function implPost(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;

  let body: ReplyBody;
  try {
    body = await req.json();
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const { clusterId, disputeId, postPublic } = body;
  const answer = (body.body ?? "").trim();
  if (!answer && !clusterId && !disputeId) {
    return fail("MISSING_FIELDS", "body or (clusterId | disputeId) required", 400);
  }

  // Live routing policy: private-only categories + SLA.
  const policy = await query<{ cfg: Record<string, unknown> }>(
    `SELECT config_payload AS cfg FROM public.policy_versions
      WHERE policy_domain = 'faculty_gatekeeper' AND status = 'ACTIVE'
      ORDER BY effective_window DESC NULLS LAST LIMIT 1`,
  );
  const routing = (policy.rows[0]?.cfg?.routing_policies ?? {}) as { private_only_categories?: string[] };
  const privateOnly = new Set(routing.private_only_categories ?? []);

  // Privacy guardrail: a private-only dispute may never be broadcast publicly.
  if (disputeId && postPublic) {
    const disp = await query<{ topic: string; question: string }>(
      `SELECT topic, question FROM public.class_doubt_escalations WHERE id = $1`,
      [disputeId],
    );
    const cat = (disp.rows[0]?.question.match(/\[PRIVATE:([a-z_]+)\]/) ?? [])[1] ?? disp.rows[0]?.topic ?? "";
    if (privateOnly.has(cat) || cat === "exam" || cat === "policy") {
      return fail("PRIVACY_LOCK", "This thread is hard-locked to private DM — public broadcast is disabled by routing policy", 403);
    }
  }

  const result = await withTransaction(
    async (client) => {
      let clusterUpdated = false;
      let disputeResolved = false;

      // 1) Knowledge gap cluster → confirmed_knowledge + resolve watches.
      if (clusterId) {
        const cl = await client.query(
          `SELECT id::text, class_id::text, subject_code, topic, question
             FROM public.class_knowledge_clusters WHERE id = $1`,
          [clusterId],
        );
        const c = cl.rows[0];
        if (c) {
          await client.query(
            `UPDATE public.class_knowledge_clusters
              SET status = 'CONFIRMED', confirmed_at = NOW(), confirmed_by = $1
              WHERE id = $2`,
            [auth.userId, clusterId] as unknown as string[],
          );
          await client.query(
            `INSERT INTO public.confirmed_knowledge
               (question_pattern, answer_text, topic, class_id, subject_code, department_id, batch_year, regulation, persona, effective_from, confirmed_by, confirmed_by_role, source_kind, source_ref)
             VALUES ($1, $2, 'academic', $3, $4, 'CSE', '24', 'JJR23', 'all', NOW(), $5, 'faculty', 'faculty_confirmation', $6)`,
            [
              c.question ?? c.topic,
              answer,
              c.class_id ?? "c0ffee00-0000-4c5e-a111-000000000001",
              c.subject_code ?? "MA1",
              auth.userId,
              `bridge-${clusterId}`,
            ] as unknown as string[],
          );
          // Resolve any open SLA watches on this cluster.
          await client.query(
            `UPDATE public.deadline_watches SET status = 'RESOLVED'
              WHERE entity_type = 'knowledge_cluster' AND entity_id = $1::uuid AND status = 'OPEN'`,
            [clusterId],
          );
          clusterUpdated = true;
        }
      }

      // 2) Private vault dispute → mark answered.
      if (disputeId) {
        const dRes = await client.query(
          `UPDATE public.class_doubt_escalations
              SET status = 'answered'
            WHERE id = $1 AND status IN ('submitted','routed')
            RETURNING 1`,
          [disputeId] as unknown as string[],
        );
        if (dRes.rows.length > 0) {
          await client.query(
            `UPDATE public.deadline_watches SET status = 'RESOLVED'
              WHERE entity_type = 'doubt_escalation' AND entity_id = $1::uuid AND status = 'OPEN'`,
            [disputeId],
          );
          disputeResolved = true;
        }
      }

      // 3) Outbox events (transactional relay).
      await client.query(
        `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
         VALUES ('BRIDGE_REPLY', $1::jsonb, 'PENDING', $2)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          JSON.stringify({ clusterId: clusterId ?? null, disputeId: disputeId ?? null, postPublic: !!postPublic, answeredBy: auth.userId }),
          `bridge-reply-${clusterId ?? disputeId ?? Date.now()}`,
        ],
      );
      if (clusterUpdated) {
        await client.query(
          `INSERT INTO public.domain_outbox (event_type, payload, status, idempotency_key)
           VALUES ('KB_CONFIRMED', $1::jsonb, 'PENDING', $2)
           ON CONFLICT (idempotency_key) DO NOTHING`,
          [
            JSON.stringify({ clusterId, source: "faculty_reply" }),
            `kb-confirmed-${clusterId}`,
          ],
        );
      }

      // 4) Audit row.
      if (clusterId || disputeId) {
        await client.query(
          `INSERT INTO public.bridge_replies (class_id, dispute_id, faculty_id, category, body, post_public, outbox_event_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            null,
            disputeId ?? null,
            auth.userId,
            clusterId ? "knowledge_gap" : "private_vault",
            answer,
            !!postPublic,
            "BRIDGE_REPLY",
          ] as unknown as string[],
        );
      }

      return { clusterUpdated, disputeResolved, postedPublic: clusterUpdated && !disputeResolved && !!postPublic };
    },
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok(result);
}

export const POST = withApiChain(implPost, {
  route: "/api/faculty/bridge/reply",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "faculty_bridge_reply", maxRequests: 60, windowMs: 60_000 },
});
