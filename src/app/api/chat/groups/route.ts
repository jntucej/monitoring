import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

/**
 * /api/chat/groups — the Student Communication Hub group list.
 *
 * GET returns every group the authenticated user is an active member of,
 * enriched with:
 *   - category: 'class' | 'department' | 'global'  (the three permitted
 *     Student Communication Hub categories; staff/shift/incident groups
 *     surface as 'class' for backwards compatibility with the legacy UI)
 *   - member_count / online_member_count
 *   - last_message_at / last_message_preview (for the sidebar rows)
 *   - effective_notification_mode + mute_until (per-user preference,
 *     resolved against server time — the client never decides muting)
 *
 * POST creates a group (unchanged legacy behaviour; group creator roles).
 */
const ALL_CHAT_ROLES = [
  "student", "faculty", "staff", "hod", "deputy_warden", "hostel_manager",
  "oie", "exam_branch", "exam_superintendent", "vice_principal", "principal",
  "admin", "sysadmin", "operator", "supervisor", "caretaker", "emo",
  "mess_incharge", "dean", "chief_warden", "controller_examinations",
  "addl_controller_academic", "addl_controller_results", "addl_controller_automation",
] as const;

const GROUP_CREATOR_ROLES = new Set([
  "faculty", "hod", "deputy_warden", "hostel_manager", "oie", "exam_branch",
  "vice_principal", "principal", "admin", "sysadmin", "supervisor", "dean", "chief_warden",
]);

type Category = "class" | "department" | "global";

function categoryFor(group: {
  slug: string;
  group_type: string;
  department_id: string | null;
  is_single_class_room: boolean;
}): Category {
  if (group.slug === "global-student-chat") return "global";
  if (group.group_type === "class" && !group.is_single_class_room && group.slug.startsWith("department-"))
    return "department";
  if (group.group_type === "class" && group.is_single_class_room) return "class";
  // Staff-facing groups (hierarchy/shift/incident/custom) still surface to
  // their member roles; the hub categorises them as 'class' (their bucket).
  return "class";
}

async function handleGet(_req: Request, { auth }: { auth: AuthContext }) {
  const { rows } = await query<{
    id: string;
    slug: string;
    name: string;
    group_type: string;
    scope_key: string | null;
    announcement_only: boolean;
    is_archived: boolean;
    is_single_class_room: boolean;
    department_id: string | null;
    description: string | null;
    member_role: string;
    muted: boolean;
    unread_count: number;
    unnoted_count: number;
    member_count: number;
    online_member_count: number;
    last_message_at: string | null;
    last_message_preview: string | null;
  }>(
    `SELECT g.id, g.slug, g.name, g.group_type, g.scope_key,
            g.announcement_only, g.is_archived,
            COALESCE(g.is_single_class_room, FALSE) AS is_single_class_room,
            g.department_id, g.description,
            m.member_role, m.muted,
            (
              SELECT COUNT(*)::int
                FROM public.chat_messages cm
               WHERE cm.group_id = g.id
                 AND cm.deleted_at IS NULL
                 AND (m.last_read_at IS NULL OR cm.created_at > m.last_read_at)
            ) AS unread_count,
            (
              SELECT COUNT(*)::int
                FROM public.chat_messages cm
                LEFT JOIN public.chat_message_receipts r
                  ON r.message_id = cm.id AND r.user_id = $1::uuid
               WHERE cm.group_id = g.id
                 AND cm.message_type IN ('circular_card', 'approval_card')
                 AND r.noted_at IS NULL
            ) AS unnoted_count,
            (SELECT COUNT(*)::int FROM public.chat_group_members m2
              WHERE m2.group_id = g.id
                AND m2.effective_from <= NOW()
                AND (m2.effective_to IS NULL OR m2.effective_to > NOW())) AS member_count,
            (
              SELECT COUNT(*)::int
                FROM public.student_presence sp
                JOIN public.users pu ON pu.id = sp.student_id
               WHERE sp.student_id IN (
                   SELECT m3.user_id FROM public.chat_group_members m3
                    WHERE m3.group_id = g.id
                      AND m3.effective_from <= NOW()
                      AND (m3.effective_to IS NULL OR m3.effective_to > NOW())
                 )
                 AND sp.state IN ('on_campus', 'in_hostel')
            ) AS online_member_count,
            lm.created_at AS last_message_at,
            lm.body AS last_message_preview
       FROM public.chat_groups g
       JOIN public.chat_group_members m ON m.group_id = g.id
       LEFT JOIN LATERAL (
         SELECT cm2.created_at,
                CASE
                  WHEN cm2.deleted_at IS NOT NULL THEN '[message removed]'
                  ELSE left(cm2.body, 120)
                END AS body
           FROM public.chat_messages cm2
          WHERE cm2.group_id = g.id
          ORDER BY cm2.created_at DESC
          LIMIT 1
       ) lm ON TRUE
      WHERE m.user_id = $1::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
        AND g.is_archived = FALSE
      ORDER BY lm.created_at DESC NULLS LAST, g.updated_at DESC
      LIMIT 200`,
    [auth.userId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  // Per-group notification preferences (one query, keyed by group id).
  const { rows: prefRows } = await query<{
    group_id: string;
    notification_mode: "all" | "highlights" | "silent";
    mute_until: string | null;
    mention_policy: "notify" | "silent";
  }>(
    `SELECT group_id, notification_mode, mute_until, mention_policy
       FROM public.chat_group_notification_preferences
      WHERE user_id = $1::uuid`,
    [auth.userId],
  );
  const prefs = new Map(prefRows.map((p) => [p.group_id, p]));

  const serverNow = new Date().toISOString();
  const groups = rows.map((g) => {
    const pref = prefs.get(g.id);
    // Effective mode: a live mute_until overrides ordinary notifications,
    // but the preferred mode is restored automatically when it expires.
    const mutedNow = pref?.mute_until !== null && pref?.mute_until !== undefined
      ? pref.mute_until > serverNow
      : false;
    const effective_mode = mutedNow ? "silent" : (pref?.notification_mode ?? "all");
    return {
      id: g.id,
      slug: g.slug,
      name: g.name,
      category: categoryFor(g),
      group_type: g.group_type,
      scope_key: g.scope_key,
      description: g.description,
      department_code: g.department_id,
      announcement_only: g.announcement_only,
      member_role: g.member_role,
      member_count: g.member_count,
      online_member_count: g.online_member_count,
      last_message_at: g.last_message_at,
      last_message_preview: g.last_message_preview,
      unread_count: g.unread_count,
      unnoted_count: g.unnoted_count,
      notification_mode: pref?.notification_mode ?? "all",
      mute_until: pref?.mute_until ?? null,
      mention_policy: pref?.mention_policy ?? "notify",
      effective_notification_mode: effective_mode,
      muted: g.muted || mutedNow,
    };
  });

  return ok({ groups });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  if (!GROUP_CREATOR_ROLES.has(auth.role)) {
    return fail("FORBIDDEN", "Your role cannot create group threads.", 403);
  }

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const groupType = typeof body?.group_type === "string" ? body.group_type.trim() : "custom";
  const scopeKey = typeof body?.scope_key === "string" ? body.scope_key.trim() : null;
  const announcementOnly = Boolean(body?.announcement_only);
  const description =
    typeof body?.description === "string" ? body.description.trim().slice(0, 300) : null;

  if (!name || name.length > 120) {
    return fail("BAD_REQUEST", "Group name is required (max 120 chars).", 400);
  }
  if (!["class", "hierarchy", "shift", "incident", "custom"].includes(groupType)) {
    return fail("BAD_REQUEST", "Invalid group_type.", 400);
  }

  const slugBase =
    name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "group";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const { rows } = await query<{ id: string; slug: string; name: string; group_type: string; scope_key: string | null }>(
    `INSERT INTO public.chat_groups (slug, name, group_type, scope_key, announcement_only, description, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7::uuid)
     RETURNING id, slug, name, group_type, scope_key`,
    [slug, name, groupType, scopeKey, announcementOnly, description, auth.userId],
  );

  const group = rows[0];
  await query(
    `INSERT INTO public.chat_group_members (group_id, user_id, member_role, membership_source)
     VALUES ($1::uuid, $2::uuid, 'owner', 'explicit')
     ON CONFLICT (group_id, user_id) DO NOTHING`,
    [group.id, auth.userId],
  );

  return ok({ group }, 201);
}

export const GET = withAuthorization(handleGet, { requiredRole: [...ALL_CHAT_ROLES] });
export const POST = withAuthorization(handlePost, { requiredRole: [...ALL_CHAT_ROLES] });
