import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { sanitizeAgentPayload } from "@/lib/agent/redactor";
import { executeAgentTool, type AgentToolName } from "@/lib/agent/toolGateway";
import { isPersonalStudentQuery } from "@/lib/agent/classBridge";
import { matchConfirmedKnowledge } from "@/lib/agent/knowledgeMatcher";
import { recordAgentTrace } from "@/lib/agent/tracer";
import { requireEnabled, KillSwitchDisabledError } from "@/lib/kill-switch";
import { retrieve } from "@/lib/rag/retriever";
import { buildPrompt, type Turn } from "@/lib/rag/prompt";
import { streamCompletion } from "@/lib/rag/llm";
import { sanitizeModelOutput } from "@/lib/rag/guards";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";
import { recordStudioSseEvent, persistStudioEvent } from "@/lib/studio/studioEvents";
import { STUDIO_EVENT_SCHEMA_VERSION } from "@/lib/studio/events";

const ALL_CHAT_ROLES = [
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
  "addl_controller_academic", "addl_controller_results", "addl_controller_automation",
] as const;

async function resolveGroupId(groupIdOrSlug: string, userId: string): Promise<{ id: string; group_type: string; class_id: string | null; announcement_only: boolean; member_role: string } | null> {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(groupIdOrSlug);
  const { rows } = await query<{ id: string; group_type: string; class_id: string | null; announcement_only: boolean; member_role: string }>(
    `SELECT g.id, g.group_type, g.class_id, g.announcement_only, m.member_role
       FROM public.chat_groups g
       JOIN public.chat_group_members m ON m.group_id = g.id
      WHERE ${isUuid ? "g.id = $1::uuid" : "g.slug = $1"}
        AND m.user_id = $2::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
      LIMIT 1`,
    [groupIdOrSlug, userId],
    { currentUserId: userId },
  );
  return rows[0] ?? null;
}

/**
 * Knowledge Gap clustering. When the bot/agent cannot verify a class question
 * (matchType === 'none' or a deterministic fallback), log an abstention.
 * At >=3 similar misses in the same group, cluster them into a single
 * class_knowledge_clusters row (a "Knowledge Gap Card") for the stage-1
 * authority (Faculty Advisor / HoD) to answer once; the answer is then
 * promoted to confirmed_knowledge (the existing /api/faculty/bridge/reply
 * path). Uses a coarse token-based cluster key (no pgvector dependency) and
 * is idempotent per (class_id, normalized_query).
 */
async function clusterAbstention(params: {
  groupId: string;
  classId: string | null;
  sectionTag: string | null;
  regulation: string | null;
  question: string;
  userId: string;
  groupSlug: string;
}): Promise<{ clusterId: string | null; count: number; gapCard: boolean } | null> {
  const norm = params.question.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!norm) return null;
  const sectionTag = params.sectionTag ?? "default";
  const classId: string | null = params.classId ?? null;

  // Find or create the cluster. class_id is a nullable UUID; when the group
  // has no class FK we cluster across all class_id=NULL rows.
  const { rows: findRows } = await query<{ id: string; abstention_count: number }>(
    `SELECT id, abstention_count FROM public.class_knowledge_clusters
      WHERE ($1::uuid IS NULL AND class_id IS NULL) OR class_id = $1::uuid
        AND topic = $2 AND status = 'OPEN'
        AND (subject_code IS NULL OR subject_code = 'general')
      ORDER BY created_at DESC LIMIT 1`,
    [classId, norm],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string; abstention_count: number }[] }; });

  let clusterId: string | null = null;
  let count: number;
  if (findRows[0]) {
    clusterId = findRows[0].id;
    count = findRows[0].abstention_count + 1;
    await query(`UPDATE public.class_knowledge_clusters SET abstention_count = $1, question = $2 WHERE id = $3::uuid`, [
      count, params.question.slice(0, 400), clusterId,
    ]);
  } else {
    const { rows: insRows } = await query<{ id: string }>(
      `INSERT INTO public.class_knowledge_clusters (class_id, subject_code, section_tag, topic, question, sample_questions, abstention_count, status)
       VALUES ($1::uuid, 'general', $2, $3, $4, $5::jsonb, 1, 'OPEN')
       RETURNING id`,
      [classId, sectionTag, norm, params.question.slice(0, 400), JSON.stringify([params.question])],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { id: string }[] }; });
    if (!insRows[0]) return null;
    clusterId = insRows[0].id;
    count = 1;
  }

  // Log the individual abstention (trace + self-teaching signal).
  await query(
    `INSERT INTO public.agent_abstentions (normalized_query, scope_filter, group_slug, cluster_id, status)
     VALUES ($1, $2::jsonb, $3, $4::uuid, 'OPEN')`,
    [norm, JSON.stringify({ class_id: classId ?? "any", regulation: params.regulation ?? null, user: params.userId }), params.groupSlug, clusterId],
  ).catch(() => {});

  const GAP_THRESHOLD = 3;
  const gapCard = count >= GAP_THRESHOLD;

  // Phase 3 — emit a studio event when a Knowledge Gap Card is (re)recorded so
  // the Studio knowledge-graph view refreshes. Fire-and-forget; a publish
  // failure must never break the chat reply.
  if (gapCard && clusterId) {
    const event = {
      id: crypto.randomUUID(),
      type: "knowledge.gap.recorded" as const,
      schemaVersion: STUDIO_EVENT_SCHEMA_VERSION,
      timestamp: new Date().toISOString(),
      source: "chat:abstention",
      entityId: clusterId,
      correlationId: null,
      payload: { clusterId, count, groupSlug: params.groupSlug, topic: norm },
      provenance: "agent_abstentions",
    };
    recordStudioSseEvent(event);
    void persistStudioEvent(event, `gap:${clusterId}:${count}`).catch(() => {});
  }

  return { clusterId, count, gapCard };
}

async function handleGet(req: Request, { auth }: { auth: AuthContext }) {
  const parts = new URL(req.url).pathname.split("/");
  const groupIdOrSlug = parts[parts.length - 2];
  const membership = await resolveGroupId(groupIdOrSlug, auth.userId);
  if (!membership) {
    return fail("NOT_FOUND", "Group not found or access denied.", 404);
  }

  const { rows } = await query<{
    id: string;
    sender_kind: string;
    message_type: string;
    body: string;
    ref_kind: string | null;
    ref_id: string | null;
    metadata: Record<string, unknown>;
    created_at: string;
    sender_name: string | null;
    sender_role: string | null;
    noted_at: string | null;
  }>(
    `SELECT cm.id, cm.sender_kind, cm.message_type,
            CASE WHEN cm.deleted_at IS NOT NULL THEN '[Message removed]' ELSE cm.body END AS body,
            cm.ref_kind, cm.ref_id,
            CASE WHEN cm.deleted_at IS NOT NULL THEN '{}'::jsonb ELSE cm.metadata END AS metadata,
            cm.created_at, cm.deleted_at, cm.recalled_at, cm.recall_reason,
            u.name AS sender_name, u.role AS sender_role,
            r.noted_at
       FROM public.chat_messages cm
       LEFT JOIN public.users u ON u.id = cm.sender_id
       LEFT JOIN public.chat_message_receipts r
         ON r.message_id = cm.id AND r.user_id = $2::uuid
      WHERE cm.group_id = $1::uuid
      ORDER BY cm.created_at ASC
      LIMIT 100`,
    [membership.id, auth.userId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  await query(
    `UPDATE public.chat_group_members
        SET last_read_at = NOW()
      WHERE group_id = $1::uuid AND user_id = $2::uuid`,
    [membership.id, auth.userId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok({
    messages: sanitizeAgentPayload(rows, auth.role),
  });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const parts = new URL(req.url).pathname.split("/");
  const groupIdOrSlug = parts[parts.length - 2];
  const membership = await resolveGroupId(groupIdOrSlug, auth.userId);
  if (!membership) {
    return fail("NOT_FOUND", "Group not found or access denied.", 404);
  }

  if (membership.announcement_only && membership.member_role === "member") {
    return fail("FORBIDDEN", "This group is announcement-only.", 403);
  }

  const body = await req.json().catch(() => null);
  const text = typeof body?.body === "string" ? body.body.trim() : "";
  const messageType = typeof body?.message_type === "string" ? body.message_type : "text";
  const refKind = typeof body?.ref_kind === "string" ? body.ref_kind : null;
  const refId = typeof body?.ref_id === "string" ? body.ref_id : null;
  const rawMetadata = body?.metadata && typeof body.metadata === "object" ? body.metadata : {};
  let metadata = { ...rawMetadata };

  if (!text || text.length > 4000) {
    return fail("BAD_REQUEST", "Message body is required (max 4000 chars).", 400);
  }
  if (!["text", "circular_card", "approval_card", "status_card", "sticker", "poll", "reply"].includes(messageType)) {
    return fail("BAD_REQUEST", "Invalid message_type.", 400);
  }
  // Reply validation: reply_to must reference a real, un-recalled message in
  // the same group — never trust client-provided sender identity.
  if (messageType === "reply" || (metadata?.reply_to !== undefined && refKind === "message")) {
    const replyToId = typeof metadata?.reply_to === "string" ? metadata.reply_to : refId;
    if (!replyToId) {
      return fail("BAD_REQUEST", "reply_to is required for a reply message.", 400);
    }
    const { rows: parentRows } = await query<{ id: string; deleted_at: string | null }>(
      `SELECT id, deleted_at FROM public.chat_messages
        WHERE id = $1::uuid AND group_id = $2::uuid`,
      [replyToId, membership.id],
    );
    if (!parentRows.length) {
      return fail("NOT_FOUND", "Reply target not found in this group.", 404);
    }
    if (parentRows[0].deleted_at) {
      return fail("NOT_FOUND", "Reply target was recalled.", 404);
    }
    metadata = { ...metadata, reply_to: replyToId, replied_by_me: false };
  }
  if (messageType === "poll") {
    // Polls are created through /api/class-polls (the dedicated lane that
    // validates the metadata.poll shape + enforces coordinator authority).
    // Posting one through the generic message composer would bypass those
    // checks — refuse it here so the poll lane stays the single source.
    return fail("BAD_REQUEST", "Polls must be posted through the class-poll lane, not the chat composer.", 400);
  }

  const { rows } = await query<{ id: string; created_at: string }>(
    `INSERT INTO public.chat_messages (group_id, sender_id, sender_kind, message_type, body, ref_kind, ref_id, metadata)
     VALUES ($1::uuid, $2::uuid, 'user', $3, $4, $5, $6, $7::jsonb)
     RETURNING id, created_at`,
    [membership.id, auth.userId, messageType === "reply" ? "text" : messageType, text, refKind, refId, JSON.stringify(metadata)],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  await query(`UPDATE public.chat_groups SET updated_at = NOW() WHERE id = $1::uuid`, [membership.id]);

  let agentReply: unknown = null;
  if (/@agent\b/i.test(text)) {
    const agentStart = Date.now();
    const { rows: rateRows } = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
         FROM public.chat_messages
        WHERE group_id = $1::uuid
          AND sender_kind = 'agent'
          AND created_at >= NOW() - INTERVAL '1 minute'`,
      [membership.id],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ cnt: 0 }] }); });

    if ((rateRows[0]?.cnt ?? 0) >= 10) {
      return fail("RATE_LIMITED", "Too many @agent requests in this group. Please wait a minute.", 429);
    }

    if (membership.group_type === "class" && isPersonalStudentQuery(text)) {
      const privacyMsg =
        "Personal records (attendance, gate passes, fees, marks, or room details) are private. Please check your personal Student Console or open the Role Agent drawer there.";
      const { rows: agentRows } = await query<{ id: string; created_at: string }>(
        `INSERT INTO public.chat_messages (group_id, sender_kind, message_type, body, metadata)
         VALUES ($1::uuid, 'agent', 'status_card', $2, $3::jsonb)
         RETURNING id, created_at`,
        [membership.id, privacyMsg, JSON.stringify({ kind: "privacy_redirect" })],
      );
      agentReply = sanitizeAgentPayload(
        { id: agentRows[0].id, sender_kind: "agent", message_type: "status_card", body: privacyMsg, metadata: { kind: "privacy_redirect" }, created_at: agentRows[0].created_at },
        auth.role,
      );
    } else {
      const knowledgeMatch = await matchConfirmedKnowledge(
        text,
        { classId: membership.class_id, departmentId: auth.departmentId },
        auth.role,
      );

      if (knowledgeMatch.matchType === "exact" && knowledgeMatch.entry) {
        const e = knowledgeMatch.entry;
        const confirmedMsg = `Confirmed (${e.confirmed_by_role}${e.class_id ? ` · ${e.class_id}` : ""}${e.subject_code ? ` · ${e.subject_code}` : ""}): ${e.answer_text}`;
        const { rows: agentRows } = await query<{ id: string; created_at: string }>(
          `INSERT INTO public.chat_messages (group_id, sender_kind, message_type, body, metadata)
           VALUES ($1::uuid, 'agent', 'status_card', $2, $3::jsonb)
           RETURNING id, created_at`,
          [membership.id, confirmedMsg, JSON.stringify({ kind: "confirmed_knowledge_exact", entry: e })],
        );
        agentReply = sanitizeAgentPayload(
          { id: agentRows[0].id, sender_kind: "agent", message_type: "status_card", body: confirmedMsg, metadata: { kind: "confirmed_knowledge_exact", entry: e }, created_at: agentRows[0].created_at },
          auth.role,
        );
      } else if (knowledgeMatch.matchType === "partial" && knowledgeMatch.entry) {
        const e = knowledgeMatch.entry;
        const partialMsg = `${knowledgeMatch.mismatchReason} Reference answer (${e.confirmed_by_role}): ${e.answer_text} — Use Authority Bridge to confirm for your class.`;
        const { rows: agentRows } = await query<{ id: string; created_at: string }>(
          `INSERT INTO public.chat_messages (group_id, sender_kind, message_type, body, metadata)
           VALUES ($1::uuid, 'agent', 'status_card', $2, $3::jsonb)
           RETURNING id, created_at`,
          [membership.id, partialMsg, JSON.stringify({ kind: "confirmed_knowledge_partial", entry: e })],
        );
        agentReply = sanitizeAgentPayload(
          { id: agentRows[0].id, sender_kind: "agent", message_type: "status_card", body: partialMsg, metadata: { kind: "confirmed_knowledge_partial", entry: e }, created_at: agentRows[0].created_at },
          auth.role,
        );
      } else {
        // Group chat: no LLM tool-call channel, so the single default is the
        // pending-items tool. The "rule agent" (keyword → tool regex) was
        // removed on 2026-12-25; explicit tool selection lives in the
        // /api/bot/chat pipeline (body.tool → toolGateway), not in group
        // fallbacks.
        const toolName: AgentToolName = "get_pending_items";

        const toolRes = await executeAgentTool(auth, toolName, { target_ref: refId ?? text });
        const summaryText = toolRes.ok
          ? `Agent (${toolName}): ${JSON.stringify(toolRes.data)}`
          : `Agent: Unable to run ${toolName}.`;

        const { rows: agentRows } = await query<{ id: string; created_at: string }>(
          `INSERT INTO public.chat_messages (group_id, sender_kind, message_type, body, metadata)
           VALUES ($1::uuid, 'agent', 'status_card', $2, $3::jsonb)
           RETURNING id, created_at`,
          [membership.id, summaryText.slice(0, 3500), JSON.stringify({ tool: toolName, result: toolRes.data })],
        );
        agentReply = sanitizeAgentPayload(
          { id: agentRows[0].id, sender_kind: "agent", message_type: "status_card", body: summaryText, metadata: { tool: toolName, result: toolRes.data }, created_at: agentRows[0].created_at },
          auth.role,
        );
        await recordAgentTrace({
          requestId: rows[0].id,
          sessionId: membership.id,
          userId: auth.userId,
          actorRole: auth.role,
          lane: "tool",
          toolName,
          toolStatus: toolRes.ok ? "ok" : "denied",
          knowledgeMatchType: knowledgeMatch.matchType,
          draftEmitted: Boolean(toolRes.draft),
          latencyMs: Date.now() - agentStart,
        });
      }
    }
  } else if (/@bot\b/i.test(text) || /^@cej_server_bot\b/i.test(text)) {
    // ── @bot: run the real RAG bot and post its answer into the group ─────
    // Students type "@bot <question>" to ask the campus bot. Reuses the
    // existing /api/bot/chat pipeline (RAG + LLM circuit + kill-switch +
    // tracing) and records the answer as an agent-visible message so the
    // whole group sees what the bot said.
    const botStart = Date.now();
    const question = text.replace(/^@cej_server_bot\b|^@bot\b/gi, "").trim();
    if (!question) {
      return fail("BAD_REQUEST", "Type a question after @bot, e.g. '@bot when are classes over?'", 400);
    }

    const { rows: botRateRows } = await query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
         FROM public.chat_messages
        WHERE group_id = $1::uuid
          AND sender_kind = 'agent'
          AND metadata->>'bot' IS NOT NULL
          AND created_at >= NOW() - INTERVAL '1 minute'`,
      [membership.id],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ cnt: 0 }] }); });
    if ((botRateRows[0]?.cnt ?? 0) >= 5) {
      return fail("RATE_LIMITED", "Too many @bot requests in this group. Please wait a minute.", 429);
    }

    let llmDisabled = false;
    try {
      await requireEnabled("auto_llm_enabled");
    } catch (e) {
      llmDisabled = e instanceof KillSwitchDisabledError;
    }

    let botAnswer = "";
    let conversationId: string | undefined;
    if (!llmDisabled) {
      try {
        // Reuse the same RAG pipeline /api/bot/chat uses so the group-bot
        // answer is exactly what the private bot would say. We drive it
        // inline (not via the SSE endpoint) so we can capture the final text.
        const { rows: convRows } = await query<{ id: string }>(
          `INSERT INTO public.bot_conversations (user_id, title)
           VALUES ($1::uuid, $2) RETURNING id`,
          [auth.userId, question.slice(0, 60)],
        );
        conversationId = convRows[0].id;
        await query(
          `INSERT INTO public.bot_messages (conversation_id, role, content, lang)
           VALUES ($1::uuid, 'user', $2, 'en')`,
          [conversationId, question],
        );
        const ctx = await retrieve(question, auth.role);
        const { messages: prompt } = buildPrompt(question, ctx, [], "en");
        const collected: string[] = [];
        for await (const delta of streamCompletion(prompt)) {
          collected.push(delta);
        }
        botAnswer = sanitizeModelOutput(collected.join("")).trim();
      } catch {
        botAnswer = "";
      }
    }

    const deterministic = llmDisabled || !botAnswer;
    const botText = botAnswer ||
      (llmDisabled
        ? "The campus bot is temporarily offline (LLM circuit disabled by an operator). Try again later."
        : "The bot could not answer that question yet. Try rephrasing, or ask your authority in the group.");

    // Persist the assistant turn next to the user question so /api/bot/chat
    // history and cross-tab state stay consistent with the group thread.
    if (conversationId && !deterministic) {
      await query(
        `INSERT INTO public.bot_messages (conversation_id, role, content, lang)
         VALUES ($1::uuid, 'assistant', $2, 'en')`,
        [conversationId, botText],
      ).catch(() => {});
    }

    // Self-teaching loop: when the bot could not verify the answer, cluster
    // the abstention. At >=3 similar misses the cluster becomes a Knowledge
    // Gap Card (an authority-answerrable card, not a canned bot reply).
    let gapCardMeta: { clusterId: string; count: number } | null = null;
    if (deterministic) {
      const cluster = await clusterAbstention({
        groupId: membership.id,
        classId: membership.class_id,
        sectionTag: "class",
        regulation: null,
        question,
        userId: auth.userId,
        groupSlug: groupIdOrSlug,
      });
      if (cluster && cluster.gapCard && cluster.clusterId) {
        gapCardMeta = { clusterId: cluster.clusterId, count: cluster.count };
      }
    }

    const botMsgType: "status_card" | "knowledge_gap_card" = gapCardMeta ? "knowledge_gap_card" : "status_card";
    const botMsgBody = gapCardMeta
      ? `This question has been asked ${gapCardMeta.count} times without a verified answer. Routed to your Faculty Advisor / HoD to confirm once — the answer will pin here as [Official].`
      : botText;

    const { rows: botRows } = await query<{ id: string; created_at: string }>(
      `INSERT INTO public.chat_messages (group_id, sender_kind, message_type, body, metadata)
       VALUES ($1::uuid, 'agent', $2, $3, $4::jsonb)
       RETURNING id, created_at`,
      [
        membership.id,
        botMsgType,
        botMsgBody.slice(0, 3500),
        JSON.stringify({
          bot: { question, deterministic, ok: Boolean(botAnswer) },
          ...(gapCardMeta ? { knowledge_gap_cluster: gapCardMeta.clusterId, knowledge_gap_count: gapCardMeta.count } : {}),
        }),
      ],
    );
    await recordAgentTrace({
      requestId: botRows[0].id,
      sessionId: membership.id,
      userId: auth.userId,
      actorRole: auth.role,
      lane: "bot",
      toolName: "bot_chat",
      toolStatus: botAnswer ? "ok" : "denied",
      knowledgeMatchType: deterministic ? "none" : "exact",
      draftEmitted: false,
      latencyMs: Date.now() - botStart,
    });
    agentReply = sanitizeAgentPayload(
      { id: botRows[0].id, sender_kind: "agent", message_type: botMsgType, body: botMsgBody, metadata: { bot: { question, deterministic, ok: Boolean(botAnswer) }, ...(gapCardMeta ? { knowledge_gap_cluster: gapCardMeta.clusterId, knowledge_gap_count: gapCardMeta.count } : {}) }, created_at: botRows[0].created_at },
      auth.role,
    );
  }

  return ok(
    {
      message: sanitizeAgentPayload({ id: rows[0].id, body: text, message_type: messageType, created_at: rows[0].created_at }, auth.role),
      agent_reply: agentReply,
    },
    201,
  );
}

export const GET = withAuthorization(handleGet, { requiredRole: [...ALL_CHAT_ROLES] });
export const POST = withAuthorization(handlePost, { requiredRole: [...ALL_CHAT_ROLES] });
