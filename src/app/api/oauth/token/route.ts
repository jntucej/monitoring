import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual, randomUUID } from "node:crypto";
import { query } from "@/lib/postgres";
import {
  randomToken,
  sha256Base64Url,
  signAccessToken,
  readOAuthBody,
} from "@/lib/mcp/oauth/oauth";
import { isAllowedRedirectUri } from "@/lib/mcp/oauth/redirect-uri";
import {
  parseBasicCredentials,
  verifyClientSecret,
} from "@/lib/mcp/oauth/client-auth";

function parseScopes(value: string[] | string): string[] {
  return Array.isArray(value) ? value : JSON.parse(value as string);
}

function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "base64url");
  const right = Buffer.from(b, "base64url");
  return left.length === right.length && timingSafeEqual(left, right);
}

type OAuthClientAuthRow = {
  status: string;
  token_endpoint_auth_method: string;
  client_secret_hash: string | null;
};

async function authenticateOAuthClient(
  req: NextRequest,
  body: Record<string, unknown>,
  clientId: string,
): Promise<OAuthClientAuthRow | null> {
  const basic = parseBasicCredentials(req.headers.get("authorization"));
  if (basic && basic.client_id !== clientId) return null;

  const providedSecret =
    basic?.client_secret ??
    (typeof body.client_secret === "string" ? body.client_secret : undefined);

  try {
    const { rows } = await query<OAuthClientAuthRow>(
      `SELECT status, token_endpoint_auth_method, client_secret_hash
         FROM public.external_mcp_oauth_clients
        WHERE client_id = $1::uuid
        LIMIT 1`,
      [clientId],
    );
    if (!rows.length) return null;
    const row = rows[0];
    if (row.status !== "active") return null;
    if (row.token_endpoint_auth_method === "none") return row;
    if (row.token_endpoint_auth_method !== "client_secret_basic") return null;
    if (
      !providedSecret ||
      !verifyClientSecret(providedSecret, row.client_secret_hash)
    )
      return null;
    return row;
  } catch {
    return null;
  }
}

async function assertExternalClientUsable(
  externalClientId: string,
  ownerId: string,
): Promise<string[] | null> {
  const { rows } = await query<{
    status: string;
    expires_at: string | null;
    scopes: string[] | string;
    oauth_status: string;
  }>(
    `SELECT c.status, c.expires_at, c.scopes, oc.status AS oauth_status
       FROM public.external_mcp_clients c
       JOIN public.external_mcp_oauth_clients oc
         ON oc.external_client_id = c.client_id::uuid
      WHERE c.client_id = $1::uuid
        AND oc.owner_id = $2::uuid
      LIMIT 1`,
    [externalClientId, ownerId],
  );
  if (!rows.length) return null;
  const row = rows[0];
  if (row.status !== "active") return null;
  if (row.oauth_status !== "active") return null;
  if (row.expires_at && new Date(row.expires_at).getTime() <= Date.now())
    return null;
  return parseScopes(row.scopes);
}

export async function POST(req: NextRequest) {
  const body = await readOAuthBody(req);
  const grantType = body.grant_type ?? "";
  const basicCredentials = parseBasicCredentials(
    req.headers.get("authorization"),
  );
  const clientId =
    (body.client_id as string | undefined) ??
    basicCredentials?.client_id ??
    "";
  const code = body.code ?? "";
  const redirectUri = body.redirect_uri ?? "";
  const codeVerifier = body.code_verifier ?? "";
  if (!clientId || !(await authenticateOAuthClient(req, body, clientId))) {
    return NextResponse.json({ error: "invalid_client" }, { status: 401 });
  }

  if (
    grantType === "authorization_code" &&
    !isAllowedRedirectUri(redirectUri)
  ) {
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });
  }

  if (grantType === "refresh_token" && code) {
    const hash = sha256Base64Url(code);
    const { rows: existingRows } = await query<{
      token_type: string;
      client_id: string;
      owner_id: string;
      external_client_id: string;
      scopes: string[] | string;
      revoked_at: string | null;
      family_id: string;
    }>(
      `SELECT token_type, client_id, owner_id, external_client_id, scopes, revoked_at, family_id
         FROM public.external_mcp_oauth_tokens
        WHERE token_hash = $1
          AND token_type = 'refresh'
          AND client_id = $2::uuid`,
      [hash, clientId],
    );
    if (!existingRows.length)
      return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

    const existing = existingRows[0];
    if (existing.revoked_at) {
      // Refresh-token reuse: revoke the whole token family and emit a
      // security event. The client must re-authorize.
      await query(
        `UPDATE public.external_mcp_oauth_tokens
            SET revoked_at = now()
          WHERE family_id = $3::uuid
            AND revoked_at IS NULL`,
        [existing.owner_id, existing.client_id, existing.family_id],
      );
      await query(
        `INSERT INTO public.external_mcp_security_events
          (event_type, severity, owner_id, client_id, description)
         VALUES ('refresh_token_reuse', 'high', $1::uuid, $2::uuid,
                 'Refresh token reuse detected; token family revoked')`,
        [existing.owner_id, existing.external_client_id],
      );
      return NextResponse.json({ error: "invalid_grant" }, { status: 400 });
    }

    const externalScopes = await assertExternalClientUsable(
      existing.external_client_id,
      existing.owner_id,
    );
    if (!externalScopes)
      return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

    const scopes = parseScopes(existing.scopes).filter((s) =>
      externalScopes.includes(s),
    );
    if (!scopes.length)
      return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

    const { rows } = await query<{
      token_type: string;
      client_id: string;
      owner_id: string;
      external_client_id: string;
      scopes: string[] | string;
      family_id: string;
    }>(
      `UPDATE public.external_mcp_oauth_tokens
          SET revoked_at = now()
        WHERE token_hash = $1
          AND token_type = 'refresh'
        RETURNING client_id, owner_id, external_client_id, scopes, family_id`,
      [hash],
    );
    if (!rows.length)
      return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

    const rotated = rows[0];
    const accessToken = await signAccessToken({
      userId: rotated.owner_id,
      clientId: rotated.client_id,
      scopes,
    });
    await query(
      `INSERT INTO public.external_mcp_oauth_tokens
        (token_hash, token_type, client_id, owner_id, external_client_id, scopes, family_id, expires_at)
       VALUES ($1, 'access', $2, $3, $4, $5::jsonb, $6::uuid, now() + interval '15 minutes')`,
      [
        sha256Base64Url(accessToken),
        rotated.client_id,
        rotated.owner_id,
        rotated.external_client_id,
        scopes,
        rotated.family_id,
      ],
    );
    const refresh = randomToken(32);
    await query(
      `INSERT INTO public.external_mcp_oauth_tokens
        (token_hash, token_type, client_id, owner_id, external_client_id, scopes, family_id, expires_at)
       VALUES ($1, 'refresh', $2, $3, $4, $5::jsonb, $6::uuid, now() + interval '30 days')`,
      [
        sha256Base64Url(refresh),
        rotated.client_id,
        rotated.owner_id,
        rotated.external_client_id,
        scopes,
        rotated.family_id,
      ],
    );

    return NextResponse.json({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: 900,
      refresh_token: refresh,
      scope: scopes.join(" "),
    });
  }

  if (grantType !== "authorization_code") {
    return NextResponse.json(
      { error: "unsupported_grant_type" },
      { status: 400 },
    );
  }

  const codeHash = sha256Base64Url(code);
  const { rows: pendingRows } = await query<{
    client_id: string;
    owner_id: string;
    external_client_id: string;
    redirect_uri: string;
    scopes: string[] | string;
    code_challenge: string;
  }>(
    `SELECT client_id, owner_id, external_client_id, redirect_uri, scopes, code_challenge
       FROM public.external_mcp_oauth_codes
      WHERE code_hash = $1
        AND client_id = $2::uuid
        AND redirect_uri = $3
        AND consumed_at IS NULL
        AND expires_at > now()
      LIMIT 1`,
    [codeHash, clientId, redirectUri],
  );
  if (!pendingRows.length)
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

  const pending = pendingRows[0];
  // Verify PKCE before consuming the one-time code.
  if (!safeEqualHex(sha256Base64Url(codeVerifier), pending.code_challenge)) {
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });
  }

  const { rows } = await query<{
    client_id: string;
    owner_id: string;
    external_client_id: string;
    scopes: string[] | string;
  }>(
    `UPDATE public.external_mcp_oauth_codes
        SET consumed_at = now()
      WHERE code_hash = $1
        AND consumed_at IS NULL
      RETURNING client_id, owner_id, external_client_id, scopes`,
    [codeHash],
  );
  if (!rows.length)
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

  const externalScopes = await assertExternalClientUsable(
    pending.external_client_id,
    pending.owner_id,
  );
  if (!externalScopes)
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

  const scopes = parseScopes(pending.scopes).filter((s) =>
    externalScopes.includes(s),
  );
  if (!scopes.length)
    return NextResponse.json({ error: "invalid_grant" }, { status: 400 });

  const familyId = randomUUID();
  const accessToken = await signAccessToken({
    userId: pending.owner_id,
    clientId: pending.client_id,
    scopes,
  });
  await query(
    `INSERT INTO public.external_mcp_oauth_tokens
      (token_hash, token_type, client_id, owner_id, external_client_id, scopes, family_id, expires_at)
     VALUES ($1, 'access', $2, $3, $4, $5::jsonb, $6::uuid, now() + interval '15 minutes')`,
    [
      sha256Base64Url(accessToken),
      pending.client_id,
      pending.owner_id,
      pending.external_client_id,
      scopes,
      familyId,
    ],
  );
  const refresh = randomToken(32);
  await query(
    `INSERT INTO public.external_mcp_oauth_tokens
      (token_hash, token_type, client_id, owner_id, external_client_id, scopes, family_id, expires_at)
     VALUES ($1, 'refresh', $2, $3, $4, $5::jsonb, $6::uuid, now() + interval '30 days')`,
    [
      sha256Base64Url(refresh),
      pending.client_id,
      pending.owner_id,
      pending.external_client_id,
      scopes,
      familyId,
    ],
  );

  return NextResponse.json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 900,
    refresh_token: refresh,
    scope: scopes.join(" "),
  });
}

export async function GET() {
  return NextResponse.json({ error: "method_not_allowed" }, { status: 405 });
}
