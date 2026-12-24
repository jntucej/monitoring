/**
 * src/app/api/staff/circulars/route.ts
 * GET /api/staff/circulars — list active announcements/circulars for staff,
 * with acknowledgement status scoped to the caller.
 * POST /api/staff/circulars/[announcementId]/acknowledge — acknowledge a
 * circular (staff role-scoped, idempotent on unique (announcement_id, staff_id)).
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  // ── Active announcements ─────────────────────────────────────────────
  const announcements = await query<{
    id: string;
    title: string;
    message: string | null;
    priority: string;
    audience: string | null;
    scheduled_at: string | null;
    expires_at: string | null;
    is_published: boolean;
    created_by: string | null;
    created_at: string;
  }[]>(
    `SELECT id, title, message, priority, audience,
            scheduled_at, expires_at, is_published, created_by,
            created_at::text AS created_at
     FROM public.announcements
     WHERE is_published = TRUE
       AND (expires_at IS NULL OR expires_at >= NOW())
       AND (scheduled_at IS NULL OR scheduled_at <= NOW())
     ORDER BY created_at DESC`
  );

  // ── Caller's acknowledgements ────────────────────────────────────────
  const acks = await query<{
    announcement_id: string;
    acknowledged_at: string;
    acknowledgement_note: string | null;
  }[]>(
    `SELECT announcement_id, acknowledged_at::text AS acknowledged_at,
            acknowledgement_note
     FROM public.announcement_acknowledgements
     WHERE staff_id = $1`,
    [auth.userId]
  );
  const ackSet = new Set(acks.rows.map((a) => a.announcement_id));

  return ok({
    announcements: announcements.rows.map((a) => ({
      ...a,
      acknowledged: ackSet.has(a.id),
    })),
  });
}, {
  route: "/api/staff/circulars",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: false,
  csrf: false,
});
