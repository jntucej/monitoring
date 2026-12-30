// src/app/api/chat/doubts/route.ts
// GET /api/chat/doubts — student doubts chat.
// Authenticated users only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const limit = Number(req.nextUrl.searchParams.get("limit") ?? "25");
    const { rows } = await query(
      `SELECT id, user_id, subject, message, status, created_at
       FROM public.chat_doubts
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit]
    ).catch(() => ({ rows: [] }));

    return ok({
      doubts: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("chat/doubts GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load doubts.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "admin", "sysadmin"],
});
