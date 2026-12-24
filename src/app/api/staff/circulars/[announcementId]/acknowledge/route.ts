/**
 * src/app/api/staff/circulars/[announcementId]/acknowledge/route.ts
 * POST /api/staff/circulars/[announcementId]/acknowledge — acknowledge a
 * circular (staff role-scoped, idempotent on unique (announcement_id, staff_id)).
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

export const dynamic = "force-dynamic";

const AckBody = z.object({
  acknowledgement_note: z.string().max(500).optional().nullable(),
});

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: z.infer<typeof AckBody>; requestId: string }) => {
  const { auth, body } = ctx;
  const segments = req.nextUrl.pathname.split("/");
  const announcementId = segments[segments.length - 2]; // .../circulars/<id>/acknowledge

  if (!announcementId) {
    return ok({ error: "Announcement id required" }, 400);
  }

  // Idempotent: ON CONFLICT DO NOTHING keeps the original acknowledgement intact.
  const res = await query<{ id: string }[]>(
    `INSERT INTO public.announcement_acknowledgements
        (announcement_id, staff_id, acknowledgement_note)
     VALUES ($1, $2, $3)
     ON CONFLICT (announcement_id, staff_id) DO NOTHING
     RETURNING id`,
    [announcementId, auth.userId, body.acknowledgement_note ?? null]
  );

  return ok({
    acknowledged: res.rows.length > 0,
    acknowledgement: res.rows[0] ?? null,
  });
}, {
  route: "/api/staff/circulars/[announcementId]/acknowledge",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_circular_ack", maxRequests: 30 },
  bodySchema: AckBody,
  csrf: true,
});
