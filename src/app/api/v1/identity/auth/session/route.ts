import { withIamAuth, type IamActor } from "@/lib/identity/authz";
import { NextRequest } from "next/server";
import { ok } from "@/lib/identity/envelope";
import { verifyAccessToken, type AuthTokenClaims } from "@/lib/auth-token";
import { AUTH_MODE_EFFECTIVE } from "@/lib/identity/services";

export const dynamic = "force-dynamic";

/**
 * Session descriptor — reads the real access_token cookie when present,
 * reports the caller's actual identity. Falls back to a clearly-labelled
 * mock descriptor only when running in AUTH_MODE=mock with no cookie.
 */
async function handleGET(req: NextRequest, _ctx: unknown, actor: IamActor) {
  const token = req.cookies.get("access_token")?.value;

  if (token) {
    try {
      const claims = await verifyAccessToken(token);
      if (claims) {
        const exp = claims.exp as number | undefined;
        return ok({
          authenticated: true,
          mockMode: false,
          userId: actor.userId,
          role: actor.role,
          sessionId: claims.jti ? `jwt-${claims.jti}` : `session-${actor.userId}`,
          expiresAt: exp
            ? new Date(exp * 1000).toISOString()
            : new Date(Date.now() + 3600_000).toISOString(),
        });
      }
    } catch {
      /* invalid token → fall through to actor-based response */
    }
  }

  // No valid cookie: report the authenticated actor from the IAM auth layer
  // (withIamAuth has already verified the caller's JWT).
  return ok({
    authenticated: true,
    mockMode: AUTH_MODE_EFFECTIVE === "mock",
    userId: actor.userId,
    role: actor.role,
    sessionId: `session-${actor.userId}`,
    expiresAt: new Date(Date.now() + 8 * 3600_000).toISOString(),
  });
}

export const GET = withIamAuth(null, handleGET);
