import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const driveId = req.nextUrl.searchParams.get("drive_id");
  if (driveId) {
    const { rows } = await query(
      `SELECT c.id, c.status, c.channels, c.total_recipients, c.sent_count, c.failed_count, c.completed_at, c.created_at::text
         FROM public.tpo_notification_campaigns c WHERE c.drive_id = $1 ORDER BY c.created_at DESC`,
      [driveId]
    );
    return ok({ campaigns: rows });
  }
  const { rows } = await query(`SELECT c.* FROM public.tpo_notification_campaigns c ORDER BY c.created_at DESC LIMIT 50`);
  return ok({ campaigns: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  const channels: string[] = body?.channels ?? ["in_app", "email"];
  const idempotencyKey: string = body?.idempotency_key ?? `${driveId}-${auth.userId}`;
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);

  // ── Pre-dispatch validation ───────────────────────────────────────
  const d = await query<{ status: string; application_deadline: string | null }>(
    `SELECT status, application_deadline::text FROM public.tpo_placement_drives WHERE id = $1`, [driveId]
  );
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  if (d.rows[0].status !== "PUBLISHED") return fail("FORBIDDEN", "Drive not published", 403);
  if (d.rows[0].application_deadline && new Date(d.rows[0].application_deadline) < new Date()) {
    return fail("FORBIDDEN", "Application deadline has passed", 403);
  }

  // Eligibility must have been run
  const elig = await query<{ cnt: string }>(
    `SELECT COUNT(*) AS cnt FROM public.tpo_eligibility_evaluations WHERE drive_id = $1`, [driveId]
  );
  if (Number(elig.rows[0].cnt) === 0) return fail("PRECONDITION_FAILED", "Run eligibility before notifying", 400);

  // ── Idempotency: prevent duplicate campaigns ──────────────────────
  const existing = await query<{ id: string }>(
    `SELECT id FROM public.tpo_notification_campaigns WHERE idempotency_key = $1`, [idempotencyKey]
  );
  if (existing.rows.length > 0) {
    return ok({ campaign_id: existing.rows[0].id, deduplicated: true }, 200);
  }

  // ── Recipients: eligible students (including alumni) ──────────────
  // Include CURRENT, GRADUATED, ALUMNI. Filter by notification prefs.
  const recipients = await query<{ id: string }>(
    `SELECT DISTINCT u.id
       FROM public.users u
       JOIN public.tpo_eligibility_evaluations e ON e.student_id = u.id AND e.drive_id = $1 AND e.status = 'ELIGIBLE'
       JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.notification_preferences np ON np.user_id = u.id
      WHERE u.status = 'ACTIVE'
        AND (np.user_id IS NULL OR np.channels @> $2::jsonb)`,
    [driveId, JSON.stringify(channels.reduce((a: any, c: string) => ({ ...a, [c]: true }), {}))]
  );

  if (recipients.rows.length === 0) return fail("PRECONDITION_FAILED", "No eligible recipients", 400);

  const campaign = await query<{ id: string }>(
    `INSERT INTO public.tpo_notification_campaigns (drive_id, channels, total_recipients, sent_count, failed_count, status, idempotency_key, created_by)
     VALUES ($1,$2,$3,0,0,'QUEUED',$4,$5) RETURNING id`,
    [driveId, channels, recipients.rows.length, idempotencyKey, auth.userId]
  );
  const campaignId = campaign.rows[0].id;

  for (const r of recipients.rows) {
    for (const ch of channels) {
      await query(
        `INSERT INTO public.tpo_notification_recipients (campaign_id, student_id, status, channel)
         VALUES ($1,$2,'QUEUED',$3) ON CONFLICT (campaign_id, student_id, channel) DO NOTHING`,
        [campaignId, r.id, ch]
      );
    }
  }
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_campaign_create", resource: "tpo_notification_campaigns", resourceId: campaignId, afterState: { drive_id: driveId, recipients: recipients.rows.length, channels } });
  return ok({ campaign_id: campaignId, recipients: recipients.rows.length, channels }, 201);
}

export const GET = withApiChain(implGet, { route: "/api/tpo/notifications/campaign", auth: "user", requiredRole: ["tpo","tpo","tpo","tpo","admin","sysadmin"] as any, rateLimit: { keyPrefix: "tpo-camp-get", maxRequests: 60, windowMs: 60000 } });
export const POST = withApiChain(implPost, { route: "/api/tpo/notifications/campaign", auth: "user", requiredRole: ["tpo","tpo","admin","sysadmin"] as any, rateLimit: { keyPrefix: "tpo-camp-post", maxRequests: 20, windowMs: 60000 } });
