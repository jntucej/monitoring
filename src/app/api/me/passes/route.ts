// src/app/api/me/passes/route.ts
// GET /api/me/passes — returns the CURRENT user's own pass tickets,
// regardless of role. Unlike /api/permissions (which returns an action
// queue for operators/admins), this always scopes to requester_user_id
// so anyone can see their own past/active passes.
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const result = await query(
    `SELECT id, ticket_number, workflow_type, reason, description, from_date,
            to_date, status, current_stage, used_at, stage_history
       FROM public.permissions
      WHERE requester_user_id = $1::uuid
      ORDER BY created_at DESC
      LIMIT 100`,
    [auth.userId],
  );

  return ok({ passes: result.rows });
}

export const GET = withAuthorization(handleGet);
