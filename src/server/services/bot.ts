"use server";
import { query } from "@/lib/postgres";
import { randomUUID } from "crypto";

export interface BotConversation {
  id: string;
  user_id: string;
  title: string | null;
  created_at: string;
  updated_at: string;
}

export interface BotMessage {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  citations: unknown[];
  created_at: string;
  lang: string;
  source_lang: string | null;
  feedback: number | null;
}

export interface SessionData {
  id: string;
  title: string | null;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  contextTokens: {
    used: number;
    max: number;
  };
}

function generateTitle(firstMessage: string): string {
  const words = firstMessage.trim().split(/\s+/).slice(0, 8).join(" ");
  return words.length > 50 ? words.slice(0, 47) + "..." : words;
}

export async function getUserConversations(userId: string): Promise<SessionData[]> {
  const { rows } = await query<{
    id: string;
    title: string | null;
    created_at: string;
    updated_at: string;
    message_count: string;
  }>(
    `SELECT c.id, c.title, c.created_at, c.updated_at,
            COUNT(m.id) as message_count
       FROM public.bot_conversations c
       LEFT JOIN public.bot_messages m ON m.conversation_id = c.id
      WHERE c.user_id = $1::uuid
      GROUP BY c.id
      ORDER BY c.updated_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: parseInt(row.message_count, 10),
    contextTokens: { used: 0, max: 4096 }, // Placeholder - would need token counting logic
  }));
}

export async function createConversation(userId: string, firstMessage?: string): Promise<string> {
  const title = firstMessage ? generateTitle(firstMessage) : "New Chat";
  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.bot_conversations (user_id, title)
     VALUES ($1::uuid, $2)
     RETURNING id`,
    [userId, title]
  );
  return rows[0].id;
}

export async function getConversationMessages(conversationId: string, userId: string): Promise<BotMessage[]> {
  // Verify ownership
  const { rows: conv } = await query<{ id: string }>(
    `SELECT id FROM public.bot_conversations WHERE id = $1::uuid AND user_id = $2::uuid`,
    [conversationId, userId]
  );
  if (conv.length === 0) return [];

  const { rows } = await query<BotMessage>(
    `SELECT id, conversation_id, role, content, citations, created_at, lang, source_lang, feedback
       FROM public.bot_messages
      WHERE conversation_id = $1::uuid
      ORDER BY created_at ASC`,
    [conversationId]
  );
  return rows;
}

export async function clearConversationMessages(conversationId: string, userId: string): Promise<boolean> {
  // Verify ownership
  const { rows: conv } = await query<{ id: string }>(
    `SELECT id FROM public.bot_conversations WHERE id = $1::uuid AND user_id = $2::uuid`,
    [conversationId, userId]
  );
  if (conv.length === 0) return false;

  await query(
    `DELETE FROM public.bot_messages WHERE conversation_id = $1::uuid`,
    [conversationId]
  );
  return true;
}

export async function deleteConversation(conversationId: string, userId: string): Promise<boolean> {
  // Verify ownership
  const { rows: conv } = await query<{ id: string }>(
    `SELECT id FROM public.bot_conversations WHERE id = $1::uuid AND user_id = $2::uuid`,
    [conversationId, userId]
  );
  if (conv.length === 0) return false;

  // Messages are cascade deleted via FK
  await query(
    `DELETE FROM public.bot_conversations WHERE id = $1::uuid`,
    [conversationId]
  );
  return true;
}

export async function appendMessage(
  conversationId: string,
  userId: string,
  role: string,
  content: string,
  citations: unknown[] = [],
  lang: string = "en",
  sourceLang: string | null = null
): Promise<string> {
  // Verify ownership
  const { rows: conv } = await query<{ id: string }>(
    `SELECT id FROM public.bot_conversations WHERE id = $1::uuid AND user_id = $2::uuid`,
    [conversationId, userId]
  );
  if (conv.length === 0) throw new Error("Conversation not found");

  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.bot_messages (conversation_id, role, content, citations, lang, source_lang)
     VALUES ($1::uuid, $2, $3, $4::jsonb, $5, $6)
     RETURNING id`,
    [conversationId, role, content, JSON.stringify(citations), lang, sourceLang]
  );

  // Update conversation updated_at
  await query(
    `UPDATE public.bot_conversations SET updated_at = NOW() WHERE id = $1::uuid`,
    [conversationId]
  );

  return rows[0].id;
}

export async function getContextTokenUsage(conversationId: string): Promise<{ used: number; max: number }> {
  // Estimate token usage from message content length
  const { rows } = await query<{ total_chars: string }>(
    `SELECT SUM(LENGTH(content)) as total_chars
       FROM public.bot_messages
      WHERE conversation_id = $1::uuid`,
    [conversationId]
  );
  
  const chars = parseInt(rows[0]?.total_chars || "0", 10);
  // Rough estimation: ~4 chars per token
  const used = Math.ceil(chars / 4);
  const max = 4096; // Context window
  
  return { used: Math.min(used, max), max };
}

export async function getSessionTitle(conversationId: string, userId: string): Promise<string | null> {
  const { rows } = await query<{ title: string }>(
    `SELECT title FROM public.bot_conversations WHERE id = $1::uuid AND user_id = $2::uuid`,
    [conversationId, userId]
  );
  return rows[0]?.title ?? null;
}

export async function updateConversationTitle(conversationId: string, userId: string, title: string): Promise<void> {
  await query(
    `UPDATE public.bot_conversations SET title = $1, updated_at = NOW() WHERE id = $2::uuid AND user_id = $3::uuid`,
    [title, conversationId, userId]
  );
}
