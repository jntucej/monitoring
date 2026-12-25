// src/app/api/notifications/read-all/route.ts
// POST /api/notifications/read-all — mark every notification visible to the
// caller read. Visibility must match GET /api/notifications (getNotifications):
// rows addressed to the user, their role, or campus-wide broadcasts.

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok } from "@/server/http/response";
import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

async function handlePost(_req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  const { rowCount } = await query(
    `UPDATE public.notifications
        SET read_at = COALESCE(read_at, NOW())
      WHERE read_at IS NULL
        AND (
          recipient_id = $1
          OR recipient_id = $2
          OR recipient_type = $2
          OR recipient_id = 'all'
          OR recipient_type = 'all'
        )`,
    [auth.userId, auth.role],
  );

  return ok({ markedRead: rowCount ?? 0 });
}

export const POST = withMutationGuard(handlePost);
