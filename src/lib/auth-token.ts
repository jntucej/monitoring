import { SignJWT, jwtVerify, JWTPayload } from "jose";

// Node-only: crypto is a Node built-in. Guarded so this module can be
// pulled into the edge bundle (via middleware/authorization.ts) without
// crashing at import time. All JWT functions are Node-only; the edge
// runtime gets a no-op stub.
import { createRequire } from "module";
const require_ = typeof require === "function"
  ? require
  : typeof process !== "undefined" && process.versions?.node
    ? createRequire(`${process.cwd()}/package.json`)
    : (_mod: string) => {
        throw new Error(`auth-token: Node module '${_mod}' unavailable in edge runtime`);
      };
const { randomUUID, createHash } = (() => {
  try {
    const c = require_("crypto");
    return { randomUUID: c.randomUUID, createHash: c.createHash };
  } catch {
    return {
      randomUUID: () => crypto.randomUUID(),
      createHash: (_: string) => { throw new Error("createHash unavailable in edge runtime"); },
    };
  }
})();
import { requireSecret } from "@/lib/env";

interface SigningKey {
  kid: string;
  key: Uint8Array;
}

let cachedKeyRing: SigningKey[] | null = null;
let cachedKeyRingSource = "";

/**
 * Key ring format: AUTH_JWT_SECRETS=kid1:secret1,kid2:secret2,...
 * First key is the current signing key. Remaining keys are accepted
 * for verification only (rotation grace period).
 */
function getKeyRing(): SigningKey[] {
  const ringRaw = process.env.AUTH_JWT_SECRETS ?? "";
  const source = ringRaw || process.env.AUTH_JWT_SECRET || "";

  if (cachedKeyRing && cachedKeyRingSource === source) {
    return cachedKeyRing;
  }

  const ring: SigningKey[] = [];

  if (ringRaw) {
    for (const entry of ringRaw.split(",")) {
      const [kid, secret] = entry.split(":", 2);
      if (!kid || !secret || secret.length < 32) {
        throw new Error(`Invalid AUTH_JWT_SECRETS entry: ${kid ?? "<missing>"}`);
      }
      ring.push({ kid: kid.trim(), key: new TextEncoder().encode(secret.trim()) });
    }
  } else {
    const legacy = requireSecret("AUTH_JWT_SECRET", 32);
    ring.push({ kid: "auth-v1", key: new TextEncoder().encode(legacy) });
  }

  cachedKeyRing = ring;
  cachedKeyRingSource = source;
  return ring;
}

export function getAuthSigningKey(): Uint8Array {
  return getKeyRing()[0].key;
}
export function getAuthSigningKid(): string {
  return getKeyRing()[0].kid;
}

export type TokenType = "access" | "refresh";
export type TokenPurpose = "password_reset" | "qr_verification";

export interface BaseClaims extends JWTPayload {
  sub: string;
}

export interface TypedClaims extends BaseClaims {
  token_type: TokenType;
  [key: string]: unknown;
}

export interface PurposedClaims extends BaseClaims {
  purpose: TokenPurpose | string;
  email?: string;
  [key: string]: unknown;
}

export interface AuthTokenClaims extends BaseClaims {
  id?: string;
  email?: string;
  role: string;
  account_status?: string;
  name?: string;
  token_type?: TokenType | string;
  purpose?: string;
  cnf?: { jkt?: string };
  is_kiosk?: boolean;
  [key: string]: unknown;
}

/**
 * Sign AccessToken (1 hour default lifespan)
 */
export async function signAccessToken(claims: {
  sub: string;
  email?: string;
  role: string;
  account_status?: string;
  name?: string;
  jti?: string;
  kiosk?: boolean;
  mfa?: boolean;
  device_id?: string;
  [key: string]: unknown;
}): Promise<string> {
  const key = getAuthSigningKey();
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiry = issuedAt + 3600; // 1 hour

  // M4: device binding — if a device_id raw value is provided, embed its
  // SHA-256 as the `dh` claim so the auth layer can verify the presented
  // cookie against it on every request. Kiosk sessions pass no device_id
  // (headless consoles have no cookie) → no dh claim → check is skipped.
  const body: Record<string, unknown> = {
    ...claims,
    id: claims.sub,
    token_type: "access",
  };
  if (claims.device_id) {
    body.dh = createHash("sha256").update(claims.device_id).digest("hex");
  }
  delete body.device_id; // raw value must not enter the token

  return await new SignJWT(body)
    .setProtectedHeader({ alg: "HS256", typ: "JWT", kid: getAuthSigningKid() })
    .setSubject(claims.sub)
    .setJti(claims.jti ?? randomUUID())
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiry)
    .sign(key);
}

/**
 * Sign RefreshToken (7 days lifespan)
 */
export async function signRefreshToken(claims: {
  sub: string;
  email?: string;
  role: string;
  [key: string]: unknown;
}): Promise<string> {
  const key = getAuthSigningKey();
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiry = issuedAt + 7 * 24 * 3600; // 7 days

  return await new SignJWT({
    ...claims,
    id: claims.sub,
    token_type: "refresh",
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT", kid: getAuthSigningKid() })
    .setSubject(claims.sub)
    .setJti(randomUUID())
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiry)
    .sign(key);
}

/**
 * Sign Password ResetToken (1 hour lifespan with dedicated purpose)
 */
export async function signPasswordResetToken(
  userId: string,
  email?: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return await new SignJWT({ purpose: "password_reset", email })
    .setProtectedHeader({ alg: "HS256", typ: "JWT", kid: getAuthSigningKid() })
    .setSubject(userId)
    .setIssuedAt(now)
    .setExpirationTime(now + 3600) // 1 hour
    .sign(getAuthSigningKey());
}

/**
 * The ONE choke-point that touches jwtVerify for auth-secret tokens.
 */
async function verifyWithAuthSecret<T extends BaseClaims>(
  token: string,
  predicate: (p: JWTPayload) => p is T,
  expect: string
): Promise<T | null> {
  const ring = getKeyRing();
  for (const { key } of ring) {
    try {
      const { payload } = await jwtVerify(token, key, {
        algorithms: ["HS256"],
      });
      if (typeof payload.sub !== "string") return null;
      if (!predicate(payload)) {
        console.warn("[auth] token_class_mismatch", {
          expected: expect,
          got_type: (payload as Record<string, unknown>).token_type ?? (payload as Record<string, unknown>).purpose ?? null,
          sub: payload.sub,
        });
        return null;
      }
      return payload as T;
    } catch {
      continue;
    }
  }
  return null;
}

export const verifyAccessToken = (t: string) =>
  verifyWithAuthSecret<AuthTokenClaims>(
    t,
    (p): p is AuthTokenClaims => p.token_type === "access",
    "access"
  );

export const verifyRefreshToken = (t: string) =>
  verifyWithAuthSecret<AuthTokenClaims>(
    t,
    (p): p is AuthTokenClaims => p.token_type === "refresh",
    "refresh"
  );

export const verifyPasswordResetToken = (t: string) =>
  verifyWithAuthSecret<PurposedClaims>(
    t,
    (p): p is PurposedClaims => p.purpose === "password_reset",
    "password_reset"
  );

/**
 * @deprecated Never call this directly. See src/lib/auth-token.ts.
 */
export async function verifyAuthToken(_t: string): Promise<AuthTokenClaims | null> {
  throw new Error(
    "verifyAuthToken was removed. Use verifyAccessToken (access tokens) or " +
      "verifyRefreshToken (refresh tokens). Verifying a refresh token as an " +
      "access token (or vice versa) is a token-confusion vulnerability.",
  );
}

// ── Password hashing / verification ─────────────────────────────────────
// Canonical implementations live in @/server/lib/crypto to keep bcryptjs in
// the server layer. Loaded lazily (dynamic import) so this module stays
// edge-safe: a static re-export drags bcryptjs + node:module createRequire
// into every Edge/client chunk that imports verifyAccessToken (via
// middleware/authorization.ts and postgres.ts), which hangs the webpack
// production build. Server callers keep the same async API.
export async function hashPassword(password: string): Promise<string> {
  const { hashPassword: impl } = await import("@/server/lib/crypto");
  return impl(password);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const { verifyPassword: impl } = await import("@/server/lib/crypto");
  return impl(password, hash);
}


