import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withTransaction } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { AnnouncementSchema } from "@/lib/schemas/admin";
import { addAudit } from "@/lib/db";
import { assertLength, LIMITS } from "@/lib/validation";
import { RATE_LIMITS } from "@/config/app-constants";
import type { AuthContext } from "@/lib/authContext";


type AnnouncementRow = {
  id: string;
  title: string;
  message: string;
  priority: string | null;
  audience: string | null;
  scheduled_at: string | null;
  expires_at: string | null;
  is_published: boolean;
  photo_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

async function handleGet(
  req: NextRequest,
  _ctx: { auth: AuthContext },
): Promise<Response> {
  const { searchParams } = new URL(req.url);
  const audience = searchParams.get("audience");
  const publishedOnly = searchParams.get("publishedOnly") === "true";

  const supabase = getSupabaseServiceClient();
  let query = supabase.from("announcements").select("*").order("created_at", { ascending: false });
  if (audience) query = query.eq("audience", audience);
  if (publishedOnly) query = query.eq("is_published", true);

  const { data, error } = await query;
  if (error) return fail("DB_ERROR", error.message, 500);
  return ok({ rows: (data ?? []) as AnnouncementRow[], count: data?.length ?? 0 });
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/announcements",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin_announcements", ...RATE_LIMITS.read },
});

// ── announcement fan-out ────────────────────────────────────────────────────
// Legacy announcements previously audited publish but notified nobody.
// Audience grammar (AnnouncementsManager): all|operator|faculty|student|staff.
// Map to bus scopes; 'all' stays a single global row (store fans it out).
async function fanOutAnnouncement(row: {
  id: string; title: string; message: string; audience?: string | null;
  priority?: string | null;
  target_roles?: string[] | null;
  target_departments?: string[] | null;
  target_classes?: string[] | null;
  target_users?: string[] | null;
}, actor: import("@/lib/authContext").AuthContext): Promise<void> {
  try {
    const { publishNotification } = await import("@/lib/notifications/bus");
    const targetRoles = row.target_roles ?? [];
    const targetDepartments = row.target_departments ?? [];
    const targetClasses = row.target_classes ?? [];
    const targetUsers = row.target_users ?? [];

    // If no specific targeting, fall back to legacy audience field
    if (targetRoles.length === 0 && targetDepartments.length === 0 && targetClasses.length === 0 && targetUsers.length === 0) {
      const audience = (row.audience || "all").toLowerCase();
      const scope = audience === "all" ? "global" : `role:${audience}`;
      await publishNotification({
        eventType: "announcement.published",
        scope,
        payload: { announcementId: row.id, title: row.title, body: row.message },
        channels: ["in_app"],
        title: row.title,
        message: row.message,
        priority: row.priority === "high" || row.priority === "urgent" ? "high" : "normal",
        actorRole: actor.role,
        actorId: actor.userId,
      });
      return;
    }

    // Fan out to each targeted role
    for (const role of targetRoles) {
      await publishNotification({
        eventType: "announcement.published",
        scope: `role:${role.toLowerCase()}`,
        payload: { announcementId: row.id, title: row.title, body: row.message },
        channels: ["in_app"],
        title: row.title,
        message: row.message,
        priority: row.priority === "high" || row.priority === "urgent" ? "high" : "normal",
        actorRole: actor.role,
        actorId: actor.userId,
      });
    }

    // Fan out to each targeted department
    for (const dept of targetDepartments) {
      await publishNotification({
        eventType: "announcement.published",
        scope: `dept:${dept}`,
        payload: { announcementId: row.id, title: row.title, body: row.message },
        channels: ["in_app"],
        title: row.title,
        message: row.message,
        priority: row.priority === "high" || row.priority === "urgent" ? "high" : "normal",
        actorRole: actor.role,
        actorId: actor.userId,
      });
    }

    // Fan out to each targeted class
    for (const cls of targetClasses) {
      await publishNotification({
        eventType: "announcement.published",
        scope: `class:${cls}`,
        payload: { announcementId: row.id, title: row.title, body: row.message },
        channels: ["in_app"],
        title: row.title,
        message: row.message,
        priority: row.priority === "high" || row.priority === "urgent" ? "high" : "normal",
        actorRole: actor.role,
        actorId: actor.userId,
      });
    }

    // Fan out to individual users
    if (targetUsers.length > 0) {
      await publishNotification({
        eventType: "announcement.published",
        scope: `users:${targetUsers.join(",")}`,
        payload: { announcementId: row.id, title: row.title, body: row.message },
        channels: ["in_app"],
        title: row.title,
        message: row.message,
        priority: row.priority === "high" || row.priority === "urgent" ? "high" : "normal",
        actorRole: actor.role,
        actorId: actor.userId,
      });
    }
  } catch (e) {
    console.error("[announcements] fan-out failed", e instanceof Error ? e.message : e);
  }
}

async function handlePost(
  _req: NextRequest,
  { auth, body: payload }: { auth: AuthContext; body: { title: string; message?: string; body?: string; audience?: string; targetRoles?: string[]; targetDepartments?: string[]; targetClasses?: string[]; targetUsers?: string[]; requireAcknowledgement?: boolean; priority?: string; publishNow?: boolean; publishAt?: string | null; expiry?: string | null; photoUrl?: string | null; attachments?: Array<{ type: string; url: string; label?: string; mimeType?: string; size?: number }>; richContent?: Record<string, unknown> } },
): Promise<Response> {

  try {
    assertLength(payload.title, LIMITS.ANNOUNCEMENT_TITLE, "title");
    assertLength(payload.message ?? payload.body ?? "", LIMITS.ANNOUNCEMENT_MESSAGE, "message");
  } catch (e) {
    return fail("VALIDATION_FAILED", e instanceof Error ? e.message : "invalid input", 400);
  }

  const title = payload.title;
  const message = payload.message ?? payload.body ?? "";
  // Audience: "all" or comma-joined list of roles for backwards compat
  const targetRoles = payload.targetRoles ?? (payload.audience ? payload.audience.split(",").map((r) => r.trim()).filter(Boolean) : []);
  const audience = targetRoles.length === 0 || targetRoles.includes("all") ? "all" : targetRoles.join(",");
  const targetDepartments = payload.targetDepartments ?? [];
  const targetClasses = payload.targetClasses ?? [];
  const targetUsers = payload.targetUsers ?? [];
  const requireAcknowledgement = payload.requireAcknowledgement === true;
  const priority = payload.priority ?? "medium";
  const publishNow = payload.publishNow === true;
  const publishAt = payload.publishAt ?? null;

  const isPublished = publishNow || (!publishAt || new Date(publishAt) <= new Date());
  const scheduledAt = !publishNow && publishAt && new Date(publishAt) > new Date() ? publishAt : null;

  const id = `ann-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const expiry = payload.expiry ? new Date(payload.expiry).toISOString() : null;
  const photoUrl = payload.photoUrl ?? null;
  const attachments = payload.attachments ?? [];
  const richContent = payload.richContent ?? {};
  const row = {
    id,
    title,
    message,
    priority,
    audience,
    target_roles: targetRoles,
    target_departments: targetDepartments,
    target_classes: targetClasses,
    target_users: targetUsers,
    require_acknowledgement: requireAcknowledgement,
    is_published: isPublished,
    scheduled_at: scheduledAt,
    expires_at: expiry,
    photo_url: photoUrl,
    attachments,
    rich_content: richContent,
    created_by: auth.userId,
    created_at: now,
    updated_at: now,
  };

  const inserted = await withTransaction(
    async (tx) => {
      const res = await tx.query(
        `INSERT INTO public.announcements
           (id, title, message, priority, audience, is_published, scheduled_at, expires_at, photo_url, created_by, created_at, updated_at,
            target_roles, target_departments, target_classes, target_users, require_acknowledgement,
            attachments, rich_content)
         VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz, $8::timestamptz, $9, $10, $11::timestamptz, $12::timestamptz,
                 $13::text[], $14::text[], $15::text[], $16::uuid[], $17,
                 $18::jsonb, $19::jsonb)
         RETURNING *`,
        [row.id, row.title, row.message, row.priority, row.audience,
         row.is_published, row.scheduled_at, row.expires_at, row.photo_url, row.created_by,
         row.created_at, row.updated_at,
         row.target_roles, row.target_departments, row.target_classes, row.target_users,
         row.require_acknowledgement,
         JSON.stringify(row.attachments), JSON.stringify(row.rich_content)],
      );
      if (res.rowCount === 0) throw new Error("announcements insert returned 0 rows (RLS)");
      return res.rows[0];
    },
    { currentRole: auth.role, currentUserId: auth.userId },
  );
  if (!inserted) return fail("DB_ERROR", "Announcement write returned no row", 500);

  const action = scheduledAt ? "ANNOUNCEMENT_SCHEDULED" : "ANNOUNCEMENT_CREATED";
  if (isPublished) await fanOutAnnouncement(row, auth);

  try {
    await addAudit({
      action,
      userId: auth.userId,
      role: auth.role,
      details: { id, title, audience, priority, scheduled_at: scheduledAt, published: isPublished },
    });
  } catch {}

  return ok(inserted, 201);
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/announcements",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  csrf: true,
  rateLimit: RATE_LIMITS.mutation,
  bodySchema: AnnouncementSchema,
});
