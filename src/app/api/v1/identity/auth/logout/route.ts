import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { withIamAuth, type IamActor } from "@/lib/identity/authz";
import { ok } from "@/lib/identity/envelope";
import { fetchKeycloakDiscovery } from "@/lib/identity/keycloak-oidc";
import { query } from "@/lib/postgres";
import { secureCookieOptions } from "@/lib/cookies";

export const dynamic = "force-dynamic";

/**
 * Logout / session revocation (architecture B).
 *
 * This route previously returned `loggedOut: true` without clearing any
 * cookie or revoking any session row — the refresh cookie kept minting
 * new access tokens. It now mirrors /api/auth/logout:
 *   1. Revoke the caller's whole session family (public.sessions).
 *   2. Clear access/refresh cookies (HttpOnly-safe, server Set-Cookie).
 *   3. In live mode, surface the realm end_session_endpoint (with
 *      post_logout_redirect_uri=/login) so the browser can also tear down
 *      the centralized Keycloak SSO session. Mock mode: noted, not faked.
 */
async function handlePOST(req: NextRequest, _ctx: unknown, actor: IamActor) {
  const authMode = process.env.AUTH_MODE === "mock" ? "mock" : "live";

  // 1. Revoke session family for the presented refresh cookie.
  const refreshCookie = req.cookies.get("refresh_token")?.value || req.cookies.get("refresh-token")?.value;
  if (refreshCookie) {
    const hash = crypto.createHash("sha256").update(refreshCookie).digest("hex");
    try {
      await query(
        `UPDATE public.sessions SET revoked_at = NOW()
         WHERE revoked_at IS NULL
           AND family_id = (SELECT family_id FROM public.sessions WHERE refresh_hash = $1 LIMIT 1)`,
        [hash],
      );
    } catch {
      /* best-effort, mirrors /api/auth/logout */
    }
  }
  // Actor-scoped fallback (same pattern as main logout's sessionToken arm).
  try {
    await query(`UPDATE public.sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND user_id = $1`, [actor.userId]);
  } catch {
    /* best-effort */
  }

  // 2. Keycloak end-session (advisory URL for the browser; mock-safe).
  const issuer = process.env.KEYCLOAK_ISSUER ?? "";
  let keycloak: { endSessionUrl: string; notified: boolean; reason?: string } | null = null;
  if (authMode === "live" && issuer) {
    try {
      const doc = await fetchKeycloakDiscovery(issuer);
      const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
      const sep = doc.endSessionEndpoint?.includes("?") ? "&" : "?";
      keycloak = {
        endSessionUrl: doc.endSessionEndpoint
          ? `${doc.endSessionEndpoint}${sep}post_logout_redirect_uri=${encodeURIComponent(`${base}/login`)}`
          : "",
        notified: false,
      };
    } catch (e) {
      keycloak = { endSessionUrl: "", notified: false, reason: e instanceof Error ? e.message : "discovery failed" };
    }
  }

  // 3. Clear app cookies server-side.
  const res = ok({
    loggedOut: true,
    mockMode: authMode === "mock",
    keycloak,
  }) as NextResponse;
  const clear = secureCookieOptions(req, { maxAge: 0 });
  res.cookies.set("access_token", "", clear);
  res.cookies.set("session-token", "", clear);
  res.cookies.set("refresh_token", "", clear);
  res.cookies.set("refresh-token", "", clear);
  return res;
}

export const POST = withIamAuth(null, handlePOST);
