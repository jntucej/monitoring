import { createHmac, timingSafeEqual } from "crypto";
import { requireSecret } from "@/lib/env";

/**
 * Live-Location Share Token Utilities
 *
 * HMAC-signed, expiring tokens for the /live-location/share page. A share
 * link is scoped to the sharer's own visibility rules (campus / department /
 * self) so it can never leak data the sharer isn't allowed to see:
 *   - privileged role  → scope "campus"   (everyone on campus)
 *   - dept-scoped role  → scope "dept:<code>"
 *   - self-only role    → scope "self:<user_id>"
 *
 * The /api/live-location/share page is public (no auth); it verifies the
 * token with timing-safe HMAC and re-derives pings for the embedded scope.
 */

export type LiveLocationScope =
  | { kind: "campus" }
  | { kind: "department"; code: string }
  | { kind: "self"; userId: string };

function signPayload(payload: string): string {
  return createHmac("sha256", requireSecret("QR_TOKEN_SECRET", 32))
    .update(payload)
    .digest("base64url");
}

function scopeToString(scope: LiveLocationScope): string {
  if (scope.kind === "campus") return "campus";
  if (scope.kind === "department") return `dept:${scope.code}`;
  return `self:${scope.userId}`;
}

/**
 * Create a signed live-location share token.
 * @param scope   The visibility scope the link should honour.
 * @param ttlMs   Lifetime in ms (default 1 hour).
 */
export function createLiveLocationToken(
  scope: LiveLocationScope,
  ttlMs = 60 * 60 * 1000
): string {
  const expires = Date.now() + ttlMs;
  const payload = `${scopeToString(scope)}:${expires}`;
  const sig = signPayload(payload);
  return `${payload}:${sig}`;
}

/**
 * Verify a live-location share token.
 * @returns the parsed scope, or null if the token is malformed / expired /
 *          signature-invalid.
 */
export function verifyLiveLocationToken(
  token: string
): LiveLocationScope | null {
  if (!token) return null;
  // token format: "<scope-str>:<expires>:<sig>"  (sig is base64url, no ':')
  const rawParts = token.split(":");
  if (rawParts.length !== 3) return null;
  const [scopeStr, expiresStr, sig] = rawParts;
  const expires = parseInt(expiresStr, 10);
  if (!expires || Date.now() > expires) return null;
  const payload = `${scopeStr}:${expires}`;
  const expected = signPayload(payload);
  const a = Buffer.from(sig, "base64url");
  const b = Buffer.from(expected, "base64url");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (scopeStr === "campus") return { kind: "campus" };
  if (scopeStr.startsWith("dept:")) {
    const code = scopeStr.slice(5);
    return code ? { kind: "department", code } : null;
  }
  if (scopeStr.startsWith("self:")) {
    const userId = scopeStr.slice(5);
    return userId ? { kind: "self", userId } : null;
  }
  return null;
}
