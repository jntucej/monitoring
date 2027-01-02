import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/sessions/[id]/messages — fetch messages for a session
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const sessionId = segments[segments.length - 2] ?? "";
  if (!sessionId) return new Response(JSON.stringify({ messages: [] }));
  const userId = auth.userId;

  const { rows } = await query<{
    id: string;
    conversation_id: string;
    role: string;
    content: string;
    citations: unknown[];
    created_at: string;
    lang: string;
    source_lang: string | null;
    feedback: number | null;
  }>(
    `SELECT id, conversation_id, role, content, citations, created_at, lang, source_lang, feedback
       FROM public.bot_messages
      WHERE conversation_id = $1::uuid
      ORDER BY created_at ASC`,
    [sessionId]
  );

  return new Response(JSON.stringify(rows), {
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * DELETE /api/sessions/[id]/messages — clear messages from session
 */
async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const sessionId = segments[segments.length - 2] ?? "";
  const userId = auth.userId;
  if (!sessionId) return new Response(JSON.stringify({ deleted: 0 }));

  const { rowCount } = await query(
    `DELETE FROM public.bot_messages WHERE conversation_id = $1::uuid`,
    [sessionId]
  );

  return new Response(JSON.stringify({ 
    deleted: rowCount ?? 0,
    sessionId
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});

export const DELETE = withMutationGuard(handleDelete, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});