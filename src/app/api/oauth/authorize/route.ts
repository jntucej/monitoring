import "@/lib/mcp/register-external-tools";

import { NextRequest, NextResponse } from "next/server";
import { createAuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { sha256Base64Url, randomToken } from "@/lib/mcp/oauth/oauth";
import { allowedScopesForRole } from "@/lib/mcp/security/request-authorization";
import { isAllowedRedirectUri } from "@/lib/mcp/oauth/redirect-uri";

function bearer(req: NextRequest): string {
  const raw = (req.headers.get("authorization") || "").trim();
  const m = raw.match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  return req.cookies.get("access_token")?.value || raw;
}

function redirect(uri: string, params: Record<string, string>) {
  const url = new URL(uri);
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  return NextResponse.redirect(url.toString(), 302);
}

async function handleAuthorize(req: NextRequest) {
  const url = new URL(req.url);
  const params = Object.fromEntries(url.searchParams.entries());
  const responseType = params.response_type ?? "code";
  const clientId = params.client_id ?? "";
  const redirectUri = params.redirect_uri ?? "";
  const requestedScope = params.scope ?? "";
  const state = params.state ?? "";
  const challenge = params.code_challenge ?? "";
  const method = params.code_challenge_method ?? "S256";

  if (responseType !== "code" || !challenge || method !== "S256") {
    return new NextResponse("Unsupported OAuth authorization request", {
      status: 400,
    });
  }

  try {
    const token = bearer(req);
    if (!token)
      return new NextResponse(
        "OAuth authorization requires an authenticated browser session",
        { status: 401 },
      );
    const auth = await createAuthContext(token);
    if (!auth.role || !auth.isActive)
      return new NextResponse(
        "OAuth authorization requires an active session",
        { status: 401 },
      );
    if (!isAllowedRedirectUri(redirectUri)) {
      return new NextResponse("Invalid redirect_uri", { status: 400 });
    }

    const { rows } = await query<{
      client_id: string;
      external_client_id: string;
      redirect_uris: string[] | string;
      scopes: string[] | string;
      status: string;
    }>(
      `SELECT client_id, external_client_id, redirect_uris, scopes, status
         FROM public.external_mcp_oauth_clients
        WHERE client_id = $1::uuid AND owner_id = $2::uuid AND status = 'active'`,
      [clientId, auth.userId],
    );
    if (!rows.length)
      return new NextResponse("Unknown OAuth client", { status: 400 });

    const row = rows[0];
    const redirectUris = Array.isArray(row.redirect_uris)
      ? row.redirect_uris
      : JSON.parse(row.redirect_uris as string);
    const scopes = Array.isArray(row.scopes)
      ? row.scopes
      : JSON.parse(row.scopes as string);
    const scope = requestedScope || scopes[0] || "";
    if (!scope) return new NextResponse("Missing OAuth scope", { status: 400 });
    if (!redirectUris.includes(redirectUri)) {
      return new NextResponse("redirect_uri is not registered", {
        status: 400,
      });
    }
    const allowed = new Set(
      allowedScopesForRole(auth.role, auth.roles ?? [auth.role]),
    );
    if (!scopes.includes(scope) || !allowed.has(scope)) {
      return new NextResponse("Unsupported OAuth scope", { status: 400 });
    }

    // Do not re-hydrate/overwrite the external client: that can revive a
    // revoked/suspended client or reset grants/expiry. Validate the authoritative
    // row and refuse if it is no longer usable.
    const { rows: clientRows } = await query<{
      status: string;
      expires_at: string | null;
      owner_id: string;
      scopes: string[] | string;
    }>(
      `SELECT status, expires_at, owner_id::text AS owner_id, scopes
         FROM public.external_mcp_clients
        WHERE client_id = $1::uuid
        LIMIT 1`,
      [row.external_client_id],
    );
    if (!clientRows.length)
      return new NextResponse("Unknown OAuth client", { status: 400 });
    const client = clientRows[0];
    if (client.owner_id !== auth.userId) {
      return new NextResponse("OAuth client is not owned by this user", {
        status: 403,
      });
    }
    if (client.status !== "active") {
      return new NextResponse("OAuth client is not active", { status: 403 });
    }
    if (
      client.expires_at &&
      new Date(client.expires_at).getTime() <= Date.now()
    ) {
      return new NextResponse("OAuth client has expired", { status: 400 });
    }
    const externalScopes = Array.isArray(client.scopes)
      ? client.scopes
      : JSON.parse(client.scopes as string);
    if (!externalScopes.includes(scope)) {
      return new NextResponse("Unsupported OAuth scope", { status: 400 });
    }

    const code = randomToken(32);
    const codeHash = sha256Base64Url(code);
    await query(
      `INSERT INTO public.external_mcp_oauth_codes
        (code_hash, client_id, owner_id, external_client_id, redirect_uri, scopes, code_challenge, expires_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, $6::jsonb, $7, now() + interval '60 seconds')`,
      [
        codeHash,
        row.client_id,
        auth.userId,
        row.external_client_id,
        redirectUri,
        [scope],
        challenge,
      ],
    );

    return redirect(redirectUri, { code, ...(state ? { state } : {}) });
  } catch {
    return new NextResponse("OAuth authorization failed", { status: 500 });
  }
}

export const GET = handleAuthorize;
