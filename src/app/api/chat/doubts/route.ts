// src/app/api/chat/doubts/route.ts
// GET /api/chat/doubts — student doubts routed privately to authority.
// Reads class_doubt_escalations (migration 20270131000041); never a fabricated
// chat_doubts table. Students see their own doubts; faculty/admin/sysadmin
// see the escalation queue.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface DoubtRow {
  id: string;
  topic: string;
  question: string;
  target_role: string;
  status: string;
  authority_reply: string | null;
  answered_at: string | null;
  created_at: string;
}

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const rawLimit = Number(req.nextUrl.searchParams.get("limit") ?? "25");
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(1, Math.trunc(rawLimit)), 100) : 25;

  const isStudent = ctx.auth.role === "student" || ctx.auth.role === "parent" || ctx.auth.role === "guardian";
  const { rows } = isStudent
    ? await query<DoubtRow>(
        `SELECT id::text AS id, topic, question, target_role, status,
                authority_reply, answered_at::text AS answered_at, created_at::text AS created_at
           FROM public.class_doubt_escalations
          WHERE asked_by = $1::uuid
          ORDER BY created_at DESC
          LIMIT $2`,
        [ctx.auth.userId, limit],
      )
    : await query<DoubtRow>(
        `SELECT id::text AS id, topic, question, target_role, status,
                authority_reply, answered_at::text AS answered_at, created_at::text AS created_at
           FROM public.class_doubt_escalations
          ORDER BY created_at DESC
          LIMIT $1`,
        [limit],
      );

  const doubts = rows.map((r) => ({
    id: r.id,
    category: r.topic,
    question: r.question,
    routed_to_role: r.target_role,
    status: r.status,
    reply: r.authority_reply,
    answeredAt: r.answered_at,
    createdAt: r.created_at,
  }));

  return ok({ doubts, count: doubts.length });
}

export const GET = withApiChain(implGet, {
  route: "/api/chat/doubts",
  auth: "user",
  requiredRole: ["student", "faculty", "admin", "sysadmin", "hod", "parent", "guardian"],
  rateLimit: { keyPrefix: "chat-doubts", maxRequests: 60, windowMs: 60_000 },
});

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
