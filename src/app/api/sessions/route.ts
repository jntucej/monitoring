import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * GET /api/sessions — list user's sessions
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;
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

  return new Response(JSON.stringify(rows), {
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * POST /api/sessions — create new session
 */
async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;
  const { title, firstMessage } = await req.json();

  const titleTrimmed = title?.trim() || "Untitled Chat";
  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.bot_conversations (user_id, title) 
       VALUES ($1::uuid, $2)
      RETURNING id`,
    [userId, titleTrimmed]
  );

  return new Response(JSON.stringify({ 
    sessionId: rows[0].id,
    title: titleTrimmed,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }), {
    headers: { "Content-Type": "application/json" },
  });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["student", "faculty", "staff", "hod", "oie", "admin", "sysadmin", "supervisor", "exam_superintendent", "vice_principal", "principal"],
});