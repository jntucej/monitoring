import { errMsg } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { addAudit, findUserById, withTransaction } from "@/lib/db";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";

function getIdFromPath(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1]);
}

// GET /api/admin/sessions/:id — one session (or every session for a user).
// `id` may be a sessions.id UUID or a users.id UUID. Used by the session
// location drawer, which needs created/expiry/UA alongside the geo lookup.
async function handleGet(req: NextRequest) {
  const id = getIdFromPath(req);
  if (!id) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION_ERROR", message: "Session id is required." } },
      { status: 400 },
    );
  }

  try {
    const { rows } = await query<Record<string, unknown>>(
      `SELECT s.id, s.user_id, s.created_at, s.last_seen_at, s.expires_at,
              s.ip_address, s.user_agent,
              (to_jsonb(s) -> 'location') AS location,
              (to_jsonb(s) -> 'family_id') AS family_id,
              (to_jsonb(s) -> 'rotated_at') AS rotated_at,
              u.name, u.email, u.role, u.status, u.department_id
         FROM sessions s
         JOIN users u ON u.id = s.user_id
        WHERE s.id::text = $1
           OR s.user_id::text = $1
        ORDER BY s.last_seen_at DESC NULLS LAST
        LIMIT 25`,
      [id],
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_FOUND", message: "Session not found." } },
        { status: 404 },
      );
    }

    return NextResponse.json({ success: true, data: rows });
  } catch (err) {
    console.error("admin/sessions/[id] GET error:", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load session." } },
      { status: 500 },
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ["admin", "sysadmin"] });


async function handleDelete(req: NextRequest, { auth }: { auth: AuthContext }) {
  const targetUserId = getIdFromPath(req);
  const actorId = auth.userId;

  try {
    const supabase = getSupabaseServiceClient();

    // Bug 126: createAuthContext checks session_version, NOT handle — rotating
    // handle alone never invalidated live JWTs, so "Force Logout" was a no-op.
    // Bump session_version so every existing token is rejected on next request.
    const { data: cur } = await supabase
      .from("users")
      .select("session_version")
      .eq("id", targetUserId)
      .maybeSingle();
    // RLS write discipline: users & sessions are RLS tables;
    // all writes go through withTransaction.
    const newHandle = `user_${randomUUID()}`;
    const newVersion = (cur?.session_version ?? 0) + 1;
    await withTransaction(async (client) => {
      await client.query(
        "UPDATE public.users SET handle = $1, session_version = $2 WHERE id = $3",
        [newHandle, newVersion, targetUserId]
      );
      await client.query(
        "DELETE FROM public.sessions WHERE user_id = $1",
        [targetUserId]
      );
    }, { currentUserId: actorId });

    const targetUser = await findUserById(targetUserId);

    await addAudit({
      userId: actorId,
      action: "SESSION_FORCE_REVOKED",
      details: { targetUserId, targetUserName: targetUser?.name },
    });

    return NextResponse.json({
      success: true,
      message: `Active session for user '${targetUser?.name || targetUserId}' revoked successfully`,
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: errMsg(error) } },
      { status: 500 }
    );
  }
}

export const DELETE = withMutationGuard(handleDelete, {requiredRole: ["sysadmin"]});
