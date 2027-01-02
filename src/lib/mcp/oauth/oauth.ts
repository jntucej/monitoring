import { createHash, randomUUID, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

const ISSUER = "cejos-mcp";
const AUDIENCE = "cejos-mcp";
const DEFAULT_SECRET =
  process.env.MCP_OAUTH_SECRET ||
  (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test"
    ? "dev-oauth-secret-change-me"
    : "");

export function oauthSecretKey(): Uint8Array {
  if (!DEFAULT_SECRET) throw new Error("MCP_OAUTH_SECRET is not configured");
  return new TextEncoder().encode(DEFAULT_SECRET);
}

export function oauthIssuer(): string {
  return process.env.MCP_OAUTH_ISSUER || "https://cejos.example.com";
}

export function sha256Base64Url(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export async function readOAuthBody(
  req: Request,
): Promise<Record<string, string>> {
  const contentType = req.headers.get("content-type") ?? "";
  const text = await req.text();
  if (contentType.includes("application/json")) {
    try {
      const body = JSON.parse(text);
      return parseFormBody(body);
    } catch {
      return {};
    }
  }
  const params = new URLSearchParams(text);
  return Object.fromEntries(params.entries());
}

export function parseFormBody(body: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (body && typeof body === "object" && !Array.isArray(body)) {
    for (const [key, value] of Object.entries(
      body as Record<string, unknown>,
    )) {
      if (typeof value === "string") out[key] = value;
    }
  }
  return out;
}

export async function signAccessToken(input: {
  userId: string;
  clientId: string;
  scopes: string[];
  jti?: string;
}): Promise<string> {
  return new SignJWT({
    sub: input.userId,
    client_id: input.clientId,
    scope: input.scopes.join(" "),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(oauthIssuer())
    .setAudience(AUDIENCE)
    .setJti(input.jti ?? randomUUID())
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(oauthSecretKey());
}

export async function verifyAccessToken(token: string): Promise<{
  sub: string;
  client_id: string;
  scope: string;
  jti: string;
  exp: number;
} | null> {
  try {
    const { payload } = await jwtVerify(token, oauthSecretKey(), {
      issuer: oauthIssuer(),
      audience: AUDIENCE,
    });
    const sub = typeof payload.sub === "string" ? payload.sub : null;
    const clientId =
      typeof payload.client_id === "string" ? payload.client_id : null;
    const scope = typeof payload.scope === "string" ? payload.scope : "";
    const jti = typeof payload.jti === "string" ? payload.jti : null;
    if (!sub || !clientId || !jti) return null;
    return {
      sub,
      client_id: clientId,
      scope,
      jti,
      exp: Number(payload.exp ?? 0),
    };
  } catch {
    return null;
  }
}
