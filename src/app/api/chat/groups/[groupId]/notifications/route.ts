import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

const MUTE_MODES = ["all", "highlights", "silent"] as const;
const MENTION_POLICIES = ["notify", "silent"] as const;

/**
 * /api/chat/groups/[groupId]/notifications — per-user group notification
 * preferences (Student Communication Hub, Part 5).
 *
 * GET  → the caller's preference for this group (default all/notify when no
 *        row exists).
 * PATCH → set { notification_mode?, mute_until?, mention_policy? }.
 *
 * Mute semantics:
 *   - notification_mode 'silent' + no mute_until = muted indefinitely until
 *     the user manually restores it.
 *   - mute_until (a future ISO timestamp) mutes ordinary notifications until
 *     that server-authoritative moment, then the preferred notification_mode
 *     applies automatically. The API stores the timestamp; it never trusts
 *     client-side timers, and never rewrites notification_mode on expiry.
 *   - Muting one group never affects membership, delivery, or unread counts
 *     — those are read-state, and the mute only gates the notification
 *     fan-out (dispatch_notifications / the hub's browser Notification API).
 *
 * Mention policy: when a group is muted, @mentions in that group still fire
 * a notification for that user only if mention_policy = 'notify'
 * (the default); 'silent' mutes even mentions.
 */

function resolveGroupId(groupIdOrSlug: string, userId: string) {
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(groupIdOrSlug);
  return query<{ group_id: string; group_slug: string }>(
    `SELECT g.id AS group_id, g.slug AS group_slug
       FROM public.chat_groups g
       JOIN public.chat_group_members m ON m.group_id = g.id
      WHERE ${isUuid ? "g.id = $1::uuid" : "g.slug = $1"}
        AND m.user_id = $2::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
      LIMIT 1`,
    [groupIdOrSlug, userId],
    { currentUserId: userId, currentRole: "student" },
  );
}

type Pref = {
  notification_mode: string;
  mute_until: string | null;
  mention_policy: string;
};

function effectivePref(p: Pref | null, nowIso: string): {
  notification_mode: string;
  mute_until: string | null;
  mention_policy: string;
  muted_now: boolean;
  effective_mode: string;
} {
  const mode = p?.notification_mode ?? "all";
  const muteUntil = p?.mute_until ?? null;
  const mentionPolicy = p?.mention_policy ?? "notify";
  const mutedNow =
    muteUntil !== null && muteUntil !== undefined && muteUntil > nowIso ? true
    : mode === "silent" ? true
    : false;
  return {
    notification_mode: mode,
    mute_until: muteUntil,
    mention_policy: mentionPolicy,
    muted_now: mutedNow,
    // Ordinary-message notifications: silent while a live mute is active or
    // the preferred mode is silent. Mentions still respect mention_policy.
    effective_mode: mutedNow ? "silent" : mode,
  };
}

async function getPref(userId: string, groupId: string): Promise<Pref | null> {
  const { rows } = await query<{ notification_mode: string; mute_until: string | null; mention_policy: string }>(
    `SELECT notification_mode, mute_until, mention_policy
       FROM public.chat_group_notification_preferences
      WHERE user_id = $1::uuid AND group_id = $2::uuid
      LIMIT 1`,
    [userId, groupId],
  );
  return rows[0] ?? null;
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const groupIdOrSlug = decodeURIComponent((segments.length >= 2 ? segments[segments.length - 2] : ""));
  const { rows } = await resolveGroupId(groupIdOrSlug, auth.userId);
  if (rows.length === 0) return fail("NOT_FOUND", "Group not found or access denied.", 404);

  const pref = await getPref(auth.userId, rows[0].group_id);
  const eff = effectivePref(pref, new Date().toISOString());

  return ok({
    group_id: rows[0].group_id,
    group_slug: rows[0].group_slug,
    notification_mode: eff.notification_mode,
    mute_until: eff.mute_until,
    mention_policy: eff.mention_policy,
    muted_now: eff.muted_now,
    effective_mode: eff.effective_mode,
  });
}

async function handlePatch(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const groupIdOrSlug = decodeURIComponent((segments.length >= 2 ? segments[segments.length - 2] : ""));
  const { rows } = await resolveGroupId(groupIdOrSlug, auth.userId);
  if (rows.length === 0) return fail("NOT_FOUND", "Group not found or access denied.", 404);
  const groupId = rows[0].group_id;

  const body = await req.json().catch(() => null);
  const current = await getPref(auth.userId, groupId);

  let mode = current?.notification_mode ?? "all";
  let muteUntil = current?.mute_until ?? null;
  let mentionPolicy = current?.mention_policy ?? "notify";

  if (body?.notification_mode !== undefined) {
    if (!MUTE_MODES.includes(body.notification_mode)) {
      return fail("BAD_REQUEST", "notification_mode must be one of: all, highlights, silent.", 400);
    }
    mode = body.notification_mode;
    // Choosing a non-silent mode clears any indefinite mute.
    if (mode !== "silent") muteUntil = null;
  }
  if (body?.mute_until !== undefined) {
    if (body.mute_until === null || body.mute_until === "") {
      muteUntil = null;
    } else {
      const parsed = new Date(body.mute_until);
      if (Number.isNaN(parsed.getTime())) {
        return fail("BAD_REQUEST", "mute_until must be an ISO timestamp or null.", 400);
      }
      // Server-authoritative: store the requested expiry, but not earlier
      // than "now" (a past timestamp means "mute now"; the effective mute
      // is computed server-side at read time, so store at least now + 1s).
      const now = Date.now();
      muteUntil = parsed.getTime() > now ? parsed.toISOString() : new Date(now + 1000).toISOString();
      // A timed mute keeps the preferred mode; clearing it restores it.
      // Indefinite silent = notification_mode 'silent' + no mute_until.
      if (mode === "silent" && muteUntil) mode = current?.notification_mode && current.notification_mode !== "silent"
        ? current.notification_mode
        : "all";
    }
  }
  if (body?.mention_policy !== undefined) {
    if (!MENTION_POLICIES.includes(body.mention_policy)) {
      return fail("BAD_REQUEST", "mention_policy must be one of: notify, silent.", 400);
    }
    mentionPolicy = body.mention_policy;
  }

  await query(
    `INSERT INTO public.chat_group_notification_preferences
       (user_id, group_id, notification_mode, mute_until, mention_policy, updated_at)
     VALUES ($1::uuid, $2::uuid, $3, $4::timestamptz, $5, NOW())
     ON CONFLICT (user_id, group_id) DO UPDATE
       SET notification_mode = EXCLUDED.notification_mode,
           mute_until        = EXCLUDED.mute_until,
           mention_policy    = EXCLUDED.mention_policy,
           updated_at        = NOW()`,
    [auth.userId, groupId, mode, muteUntil, mentionPolicy],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  const next = await getPref(auth.userId, groupId);
  const eff = effectivePref(next, new Date().toISOString());
  return ok({
    group_id: groupId,
    notification_mode: eff.notification_mode,
    mute_until: eff.mute_until,
    mention_policy: eff.mention_policy,
    muted_now: eff.muted_now,
    effective_mode: eff.effective_mode,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: ["student", "admin", "sysadmin"] });
export const PATCH = withAuthorization(handlePatch, { requiredRole: ["student", "admin", "sysadmin"] });
