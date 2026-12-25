import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const STUDENT_HUB_ROLES = ["student"] as const;

/**
 * /api/chat/groups/[groupId]/members — group member directory for the
 * Student Communication Hub's right-hand context panel.
 *
 * Read-only, membership-scoped: the caller must be an active member of the
 * group to list anyone else in it (server-enforced — a guessed group id
 * never leaks a directory).
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  const groupIdOrSlug = decodeURIComponent((segments.length >= 2 ? segments[segments.length - 2] : ""));
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(groupIdOrSlug);

  const { rows: memRows } = await query<{ group_id: string }>(
    `SELECT g.id AS group_id
       FROM public.chat_groups g
       JOIN public.chat_group_members m ON m.group_id = g.id
      WHERE ${isUuid ? "g.id = $1::uuid" : "g.slug = $1"}
        AND m.user_id = $2::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
      LIMIT 1`,
    [groupIdOrSlug, auth.userId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );
  if (memRows.length === 0) {
    return fail("NOT_FOUND", "Group not found or access denied.", 404);
  }
  const groupId = memRows[0].group_id;

  const { rows } = await query<{
    user_id: string;
    name: string | null;
    role: string;
    handle: string | null;
    member_role: string;
    online: boolean;
  }>(
    `SELECT u.id AS user_id, u.name, u.role, u.handle,
            m.member_role,
            EXISTS (
              SELECT 1 FROM public.student_presence sp
               WHERE sp.student_id = u.id AND sp.state IN ('on_campus', 'in_hostel')
            ) AS online
       FROM public.chat_group_members m
       JOIN public.users u ON u.id = m.user_id AND u.deleted_at IS NULL
      WHERE m.group_id = $1::uuid
        AND m.effective_from <= NOW()
        AND (m.effective_to IS NULL OR m.effective_to > NOW())
      ORDER BY
        CASE m.member_role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
        u.name
      LIMIT 500`,
    [groupId],
    { currentUserId: auth.userId, currentRole: auth.role },
  );

  return ok({
    members: rows.map((r) => ({
      user_id: r.user_id,
      name: r.name,
      role: r.role,
      handle: r.handle,
      member_role: r.member_role,
      online: r.online,
    })),
    count: rows.length,
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: [...STUDENT_HUB_ROLES, "admin", "sysadmin"] });
