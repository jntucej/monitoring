// src/app/api/auth/heartbeat/route.ts
// POST /api/auth/heartbeat
//
// Records the caller's current client IP / user agent on their live session
// row and bumps `last_seen_at`. The client shell calls this on load, route
// change, tab focus, and every few minutes — so "where is this session from?"
// reflects where the user actually is *now*, not only where they logged in.
//
// This is deliberately cheap: one indexed UPDATE, no audit row. Reverse
// geolocation is kicked off in the background (cached 10 min per IP) so the
// admin Active Sessions console has coordinates ready without blocking the
// heartbeat response.

import { withMutationGuard } from "@/server/http/mutation-guard";
import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

import { verifyAccessToken } from "@/lib/auth-token";
import { query } from "@/lib/postgres";
import { extractClientIp } from "@/lib/rate-limit";
import { isPrivateIp, resolveIpLocation } from "@/lib/session-geo";
import { log } from "@/lib/log";

const UNKNOWN_IP = "unknown";

function unauthorized(message: string) {
  return NextResponse.json(
    { success: false, error: { code: "UNAUTHORIZED", message } },
    { status: 401 },
  );
}

async function handleHeartbeat(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : req.cookies.get("access_token")?.value;

  if (!token) return unauthorized("Authentication required.");

  const payload = await verifyAccessToken(token).catch(() => null);
  if (!payload?.sub) return unauthorized("Invalid or expired session.");

  // Light revalidation: heartbeat must not keep writing for an account that
  // was deactivated or whose session_version was bumped (force-logout).
  const userRes = await query<{ session_version: number | null; status: string }>(
    "SELECT session_version, status FROM users WHERE id = $1 AND deleted_at IS NULL LIMIT 1",
    [payload.sub],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { session_version: number | null; status: string }[] }; });

  const user = userRes.rows[0];
  if (!user) return unauthorized("User account not found.");
  if (user.status !== "ACTIVE") {
    return NextResponse.json(
      { success: false, error: { code: "ACCOUNT_INACTIVE", message: `User account is ${user.status}.` } },
      { status: 403 },
    );
  }
  if (
    payload.session_version != null &&
    Number(payload.session_version) !== Number(user.session_version ?? 0)
  ) {
    return unauthorized("Session revoked. Sign in again.");
  }

  const ip = extractClientIp(req);
  const userAgent = req.headers.get("user-agent")?.slice(0, 1024) ?? null;

  // Prefer the exact refresh-family row for this browser when the cookie is
  // present; fall back to the most recently active live session otherwise.
  const refreshToken = req.cookies.get("refresh_token")?.value;
  const refreshHash = refreshToken
    ? crypto.createHash("sha256").update(refreshToken).digest("hex")
    : null;

  const updated = await query<{ id: string; ip_address: string | null; last_seen_at: string | null }>(
    `WITH target AS (
       SELECT id
         FROM public.sessions
        WHERE user_id = $1
          AND revoked_at IS NULL
          AND expires_at > NOW()
        ORDER BY (refresh_hash = $4) DESC NULLS LAST, last_seen_at DESC NULLS LAST
        LIMIT 1
     )
     UPDATE public.sessions s
        SET last_seen_at = NOW(),
            -- Never wipe a real address with the proxy fallback value.
            ip_address = CASE WHEN $2 <> '${UNKNOWN_IP}' THEN $2 ELSE s.ip_address END,
            user_agent = COALESCE($3, s.user_agent)
       FROM target
      WHERE s.id = target.id
     RETURNING s.id, s.ip_address, s.last_seen_at`,
    [payload.sub, ip, userAgent, refreshHash],
  ).catch((err) => {
    console.error("[auth/heartbeat] session update failed:", err);
    return { rows: [] as { id: string; ip_address: string | null; last_seen_at: string | null }[] };
  });

  const session = updated.rows[0] ?? null;

  // Background enrichment — unawaited on purpose. The in-process cache makes
  // this at most one provider call per IP per 10 minutes across all users.
  if (session && ip !== UNKNOWN_IP && !isPrivateIp(ip)) {
    void resolveIpLocation(ip).catch(() => undefined);
  }

  return NextResponse.json({
    success: true,
    data: {
      recorded: Boolean(session),
      ip: session?.ip_address ?? (ip === UNKNOWN_IP ? null : ip),
      lastSeenAt: session?.last_seen_at ?? null,
    },
  });
}

// A token-verified, idempotent session keep-alive. withMutationGuard adds the
// same-origin check + trusted-headers on top of the per-user rate limit that
// withRateLimit previously provided.
export const POST = withMutationGuard(handleHeartbeat, {
  rateLimit: {
    windowMs: 60 * 1000,
    maxRequests: 40,
  },
});
