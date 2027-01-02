import "@/lib/mcp/register-external-tools";

import { NextRequest, NextResponse } from "next/server";
import { createAuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { randomBytes } from "node:crypto";
import { sha256Base64Url } from "@/lib/mcp/oauth/oauth";
import { allowedScopesForRole } from "@/lib/mcp/security/request-authorization";
import { hydrateClientFromDb } from "@/lib/mcp/security/client-registry";
import { isAllowedRedirectUri } from "@/lib/mcp/oauth/redirect-uri";

function bearer(req: NextRequest): string {
  const raw = (req.headers.get("authorization") || "").trim();
  const m = raw.match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  return req.cookies.get("access_token")?.value || raw;
}

export async function POST(req: NextRequest) {
  const token = bearer(req);
  if (!token)
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  try {
    const auth = await createAuthContext(token);
    if (!auth.role || !auth.isActive)
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const name = String(body?.client_name ?? body?.name ?? "").trim();
    const redirectUris = Array.isArray(body?.redirect_uris)
      ? body.redirect_uris.map(String)
      : [];
    const allowed = new Set(
      allowedScopesForRole(auth.role, auth.roles ?? [auth.role]),
    );
    const requestedScopes = Array.isArray(body?.scopes)
      ? (body.scopes as string[]).map(String)
      : [...allowed];
    if (requestedScopes.some((s) => !allowed.has(s))) {
      return NextResponse.json({ error: "unsupported_scope" }, { status: 400 });
    }
    const scopes = requestedScopes;

    if (!name || !redirectUris.length) {
      return NextResponse.json(
        { error: "invalid_client_metadata" },
        { status: 400 },
      );
    }
    if (redirectUris.length > 16 || !redirectUris.every(isAllowedRedirectUri)) {
      return NextResponse.json(
        { error: "invalid_client_metadata" },
        { status: 400 },
      );
    }
    if (!scopes.length) {
      return NextResponse.json({ error: "unsupported_scope" }, { status: 400 });
    }

    const authMethod = String(
      body?.token_endpoint_auth_method ?? "none",
    ).trim() as "none" | "client_secret_basic";
    if (authMethod !== "none" && authMethod !== "client_secret_basic") {
      return NextResponse.json(
        { error: "invalid_client_metadata" },
        { status: 400 },
      );
    }
    const clientSecret =
      authMethod === "client_secret_basic"
        ? randomBytes(32).toString("base64url")
        : null;
    const clientSecretHash = clientSecret
      ? sha256Base64Url(clientSecret)
      : null;

    const externalClientId = randomBytes(16).toString("hex");
    const oauthClientId = randomBytes(16).toString("hex");
    const secret = randomBytes(32).toString("hex");
    const secretHash = sha256Base64Url(secret);

    const externalRes = await query<{
      client_id: string;
      name: string;
      owner_id: string;
      redirect_uris: string[] | string;
      scopes: string[] | string;
      status: string;
      expires_at: string | null;
      secret_hash: string;
      created_at: string;
    }>(
      `INSERT INTO public.external_mcp_clients
        (client_id, name, owner_id, redirect_uris, scopes, status, secret_hash)
       VALUES ($1::uuid, $2, $3::uuid, $4::jsonb, $5::jsonb, 'active', $6)
       RETURNING client_id::text AS client_id, name, owner_id::text AS owner_id,
                 redirect_uris, scopes, status, expires_at::text AS expires_at,
                 secret_hash, created_at::text AS created_at`,
      [externalClientId, name, auth.userId, redirectUris, scopes, secretHash],
    );

    const row = externalRes.rows[0];
    hydrateClientFromDb({
      clientId: row.client_id,
      name: row.name,
      ownerId: row.owner_id,
      redirectUris: row.redirect_uris,
      scopes: row.scopes,
      status: row.status as "active" | "suspended" | "revoked",
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      lastActivityAt: null,
      secretHash: row.secret_hash,
      statusReason: null,
      statusChangedAt: null,
      statusChangedBy: null,
      toolGrants: null,
    });

    await query(
      `INSERT INTO public.external_mcp_oauth_clients
        (client_id, owner_id, external_client_id, client_name, redirect_uris, scopes, token_endpoint_auth_method, client_secret_hash)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::jsonb, $6::jsonb, $7, $8)`,
      [
        oauthClientId,
        auth.userId,
        externalRes.rows[0].client_id,
        name,
        redirectUris,
        scopes,
        authMethod,
        clientSecretHash,
      ],
    );

    return NextResponse.json({
      client_id: oauthClientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_secret: clientSecret,
      client_secret_expires_at: 0,
      token_endpoint_auth_method: authMethod,
      grant_types: ["authorization_code", "refresh_token"],
      redirect_uris: redirectUris,
      scopes: scopes.join(" "),
    });
  } catch {
    return NextResponse.json(
      { error: "invalid_client_metadata" },
      { status: 400 },
    );
  }
}
