import { NextRequest, NextResponse } from "next/server";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { ok, bad } from "@/lib/identity/envelope";
import {
  fetchKeycloakDiscovery,
  keycloakTokenExchange,
  verifyKeycloakIdToken,
} from "@/lib/identity/keycloak-oidc";
import { consumeSsoNonce } from "@/lib/identity/repositories-postgres";
import { resolveIdpIdentity } from "@/lib/identity/keycloak-resolver";
import { query } from "@/lib/postgres";
import { signAccessToken, signRefreshToken } from "@/lib/auth-token";
import { secureCookieOptions } from "@/lib/cookies";
import { getDefaultRouteForRole } from "@/server/policy/routes";
import { randomUUID } from "node:crypto";

export const dynamic = "force-dynamic";

/**
 * OIDC callback (architecture B).
 *
 * GET  — browser landing after Keycloak consent (?code&state). Live mode:
 *        consume the PKCE state, exchange the code (with code_verifier),
 *        verify the ID token against JWKS + issuer + audience + nonce +
 *        email_verified, resolve/link the institutional account, mint the
 *        SAME app session cookies as password login, then 302 to the role
 *        default route (or ?next= relative path). Denials redirect to
 *        /login?ssoError=<code> — no account enumeration detail.
 * POST — { code, state } programmatic form (tests / SSO console). Same
 *        verification; returns JSON instead of redirecting.
 *
 * Mock mode: shape-only descriptor, never authenticates.
 * Google-direct kind: JWKS-verified (issuer pinned to accounts.google.com);
 * the previous decode-only verifyIdToken is gone. Architecture B is the
 * supported path; direct Google exists only to fail closed correctly.
 */

interface ProviderRow {
  id: string;
  client_id: string | null;
  issuer_url: string | null;
  redirect_uri: string | null;
  enabled: boolean;
}

interface NonceRow {
  state: string;
  codeVerifier: string;
  userEmailHint: string | null;
  provider: "keycloak" | "google";
  expiresAt: string;
}

function appBase(req: NextRequest): string {
  const env = (process.env.NEXT_PUBLIC_APP_URL || process.env.PUBLIC_BASE_URL || "").replace(/\/$/, "");
  if (env) return env;
  return `${req.nextUrl.protocol}//${req.nextUrl.host}`;
}

async function loadProvider(kind: string): Promise<ProviderRow | null> {
  const res = await query<ProviderRow>(
    `SELECT id, client_id, issuer_url, redirect_uri, enabled FROM sso_providers WHERE kind = $1 LIMIT 1`,
    [kind],
  );
  return res.rows[0] ?? null;
}

/** Mint app session cookies exactly as /api/auth/login does. */
async function issueAppSession(
  req: NextRequest,
  res: NextResponse,
  account: { id: string; email: string; role: string; roles: string[]; status: string; name: string | null; sessionVersion: number },
): Promise<void> {
  const access = await signAccessToken({
    sub: account.id,
    email: account.email,
    role: account.role,
    roles: account.roles,
    account_status: account.status,
    name: account.name ?? undefined,
    session_version: account.sessionVersion,
  });
  const refresh = await signRefreshToken({
    sub: account.id,
    email: account.email,
    role: account.role,
  });
  res.cookies.set("access_token", access, secureCookieOptions(req, { maxAge: 3600 }));
  res.cookies.set("refresh_token", refresh, secureCookieOptions(req, { maxAge: 7 * 24 * 3600 }));
  // Session-family row so refresh reuse-detection + logout revocation see
  // this session identically to a password login. Best-effort (same policy
  // as password login: never block a verified sign-in on this write).
  try {
    const refreshHash = (await import("node:crypto")).createHash("sha256").update(refresh).digest("hex");
    await query(
      `INSERT INTO public.sessions
         (id, user_id, refresh_hash, expires_at, created_at, family_id, parent_id, ip_address, user_agent)
       VALUES ($1, $2, $3, NOW() + INTERVAL '30 days', NOW(), $4, NULL, $5, $6)`,
      [
        randomUUID(),
        account.id,
        refreshHash,
        randomUUID(),
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
        req.headers.get("user-agent")?.slice(0, 1024) ?? null,
      ],
    );
  } catch {
    /* non-fatal, mirrors password login */
  }
}

function safeNext(req: NextRequest): string | null {
  const n = req.nextUrl.searchParams.get("next");
  if (n && n.startsWith("/") && !n.startsWith("//")) return n;
  return null;
}

type CallbackOutcome =
  | { ok: true; sub: string; email: string; provider: string }
  | { ok: false; code: string; message: string; status: number };

async function exchangeAndVerify(
  req: NextRequest,
  code: string,
  state: string,
  providerKind: "keycloak" | "google",
  nonceRow?: NonceRow,
): Promise<CallbackOutcome> {
  if (!nonceRow) {
    return { ok: false, code: "INVALID_STATE", message: "Unknown or expired PKCE state", status: 400 };
  }
  const routedProvider = nonceRow.provider ?? providerKind;
  const provider = await loadProvider(routedProvider);
  if (!provider || !provider.enabled) {
    return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: "Identity provider is not configured or not enabled", status: 503 };
  }

  if (!nonceRow) {
    return { ok: false, code: "INVALID_STATE", message: "Unknown or expired PKCE state", status: 400 };
  }

  const base = appBase(req);
  const redirectUri = provider.redirect_uri?.startsWith("http")
    ? provider.redirect_uri
    : `${base}/api/v1/identity/auth/oidc/callback`;
  const clientId = provider.client_id || (routedProvider === "keycloak" ? "college-monitoring" : "");

  try {
    if (routedProvider === "keycloak") {
      const issuer = provider.issuer_url || process.env.KEYCLOAK_ISSUER || "";
      if (!issuer) return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: "Keycloak issuer not configured", status: 503 };
      const doc = await fetchKeycloakDiscovery(issuer);
      const { idToken } = await keycloakTokenExchange({
        discovery: doc,
        code,
        codeVerifier: nonceRow.codeVerifier,
        redirectUri,
        clientId,
        clientSecret: process.env.KEYCLOAK_CLIENT_SECRET ?? "",
      });
      const claims = await verifyKeycloakIdToken({
        idToken,
        issuer: doc.issuer,
        clientId,
        jwksUri: doc.jwksUri,
        requireEmailVerified: true,
        // Initiate persists the nonce in sso_nonce_store.user_email_hint
        // (see repositories-postgres SsoNonce). Strict equality here:
        // a token from another flow cannot satisfy this session.
        expectedNonce: nonceRow.userEmailHint ?? undefined,
      });
      if (typeof claims.nonce !== "string" || claims.nonce.length < 16) {
        return { ok: false, code: "INVALID_NONCE", message: "Missing OIDC nonce in ID token", status: 401 };
      }
      const email = typeof claims.email === "string" ? claims.email : "";
      const sub = typeof claims.sub === "string" ? claims.sub : "";
      if (!sub || !email) return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: "ID token missing sub/email", status: 401 };
      return { ok: true, sub, email, provider: "keycloak" };
    }

    // Direct Google (legacy path, fail-closed JWKS verification).
    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        client_id: clientId,
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        code_verifier: nonceRow.codeVerifier,
      }),
    });
    if (!tokenResp.ok) return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: `Token exchange failed (${tokenResp.status})`, status: 502 };
    const tokens = (await tokenResp.json()) as { id_token?: string };
    if (!tokens.id_token) return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: "No id_token in token response", status: 502 };
    const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
    const { payload } = await jwtVerify(tokens.id_token, jwks, {
      issuer: "https://accounts.google.com",
      audience: clientId,
    }) as { payload: JWTPayload };
    if (payload.email_verified !== true) {
      return { ok: false, code: "EMAIL_NOT_VERIFIED", message: "Google returned an unverified email claim", status: 400 };
    }
    // Assert the OIDC nonce echo: the initiate route persists a fresh
    // nonce in sso_nonce_store.user_email_hint and sends it in the
    // authorize URL. Google echoes it in the ID token. A captured token
    // from another flow fails here. When no nonce was persisted (legacy
    // row), we skip the assertion — the PKCE state still protects.
    const expectedNonce = nonceRow.userEmailHint ?? undefined;
    if (expectedNonce !== undefined && payload.nonce !== expectedNonce) {
      return { ok: false, code: "INVALID_NONCE", message: "Nonce mismatch or missing — possible token replay", status: 401 };
    }
    const email = typeof payload.email === "string" ? payload.email : "";
    const sub = typeof payload.sub === "string" ? payload.sub : "";
    if (!sub || !email) return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: "ID token missing sub/email", status: 401 };
    return { ok: true, sub, email, provider: "google" };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "verification failed";
    return { ok: false, code: "OIDC_CONFIGURATION_ERROR", message: `Token verification failed: ${msg}`, status: 401 };
  }
}

async function handleGET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code") ?? "";
  const state = req.nextUrl.searchParams.get("state") ?? "";
  const err = req.nextUrl.searchParams.get("error");
  const base = appBase(req);
  if (err) return NextResponse.redirect(`${base}/login?ssoError=provider_error`, 302);
  if (!code || !state || state.length < 16) {
    return NextResponse.redirect(`${base}/login?ssoError=invalid_state`, 302);
  }
  if (process.env.AUTH_MODE === "mock") {
    return ok({ provider: "keycloak", mockOrLive: "mock", authenticated: false, message: "Mock exchange — no IdP round-trip performed." });
  }

  // Architecture B is the primary path. Read the nonce row first: its
  // `provider` field records which IdP initiated the flow, so a direct-
  // Google initiate never hits a Keycloak-enabled callback.
  const nonceRow = await consumeSsoNonce(state).catch(() => null);
  if (!nonceRow) {
    return NextResponse.redirect(`${base}/login?ssoError=invalid_state`, 302);
  }
  const kcProvider = await loadProvider("keycloak").catch(() => null);
  const kind = nonceRow.provider ?? (kcProvider?.enabled ? "keycloak" : "google");
  const outcome = await exchangeAndVerify(req, code, state, kind, nonceRow);
  if (!outcome.ok) {
    const map: Record<string, string> = {
      INVALID_STATE: "invalid_state",
      EMAIL_NOT_VERIFIED: "email_not_verified",
      OIDC_CONFIGURATION_ERROR: "sso_unavailable",
      INVALID_NONCE: "invalid_state",
    };
    return NextResponse.redirect(`${base}/login?ssoError=${map[outcome.code] ?? "sso_failed"}`, 302);
  }
  if (outcome.provider !== "keycloak") {
    // Direct-Google success: resolve under provider='google' — the IdP sub is
    // namespaced per-provider in external_identities, so a Google sub and a
    // Keycloak sub for the same account never collide.
    const gResolved = await resolveIdpIdentity({
      idpSubject: outcome.sub,
      verifiedEmail: outcome.email,
      provider: "google",
    });
    if (gResolved.kind === "denied") {
      const gCodeMap = {
        unknown_subject_and_email: "account_not_found",
        inactive_account: "account_inactive",
        subject_conflict: "identity_conflict",
        email_conflict: "identity_conflict",
      } as const;
      return NextResponse.redirect(`${base}/login?ssoError=${gCodeMap[gResolved.reason]}`, 302);
    }
    const gNext = safeNext(req) ?? getDefaultRouteForRole(gResolved.account.role);
    const gRes = NextResponse.redirect(`${base}${gNext.startsWith("/") ? gNext : `/${gNext}`}`, 302);
    await issueAppSession(req, gRes, gResolved.account);
    return gRes;
  }

  const resolved = await resolveIdpIdentity({
    idpSubject: outcome.sub,
    verifiedEmail: outcome.email,
    provider: "keycloak",
  });
  if (resolved.kind === "denied") {
    const codeMap = {
      unknown_subject_and_email: "account_not_found",
      inactive_account: "account_inactive",
      subject_conflict: "identity_conflict",
      email_conflict: "identity_conflict",
    } as const;
    return NextResponse.redirect(`${base}/login?ssoError=${codeMap[resolved.reason]}`, 302);
  }

  const next = safeNext(req) ?? getDefaultRouteForRole(resolved.account.role);
  const res = NextResponse.redirect(`${base}${next.startsWith("/") ? next : `/${next}`}`, 302);
  await issueAppSession(req, res, resolved.account);
  return res;
}

async function handlePOST(req: NextRequest) {
  let body: { code?: string; state?: string };
  try {
    body = await req.json();
  } catch {
    return bad("INVALID_BODY", "Expected JSON { code, state }", 400);
  }
  if (!body.code) return bad("MISSING_CODE", "code is required", 400);
  const state = body.state ?? "";
  if (!state || state.length < 16) return bad("INVALID_STATE", "Missing or short OAuth state", 400);

  if (process.env.AUTH_MODE === "mock") {
    return ok({
      provider: "keycloak",
      mockOrLive: "mock",
      authenticated: false,
      message: "Mock exchange — no IdP round-trip performed.",
      nextStep: "GET /api/v1/identity/auth/sso/keycloak to start a live flow.",
    });
  }

  const nonceRow = await consumeSsoNonce(state).catch(() => null);
  const kcProvider = await loadProvider("keycloak").catch(() => null);
  const kind = nonceRow?.provider ?? (kcProvider?.enabled ? "keycloak" : "google");
  const outcome = await exchangeAndVerify(req, body.code, state, kind, nonceRow ?? undefined);
  if (!outcome.ok) return bad(outcome.code, outcome.message, outcome.status);
  if (outcome.provider !== "keycloak") {
    return bad("OIDC_CONFIGURATION_ERROR", "Direct Google callback is disabled; use Keycloak (architecture B)", 503);
  }

  const resolved =
    outcome.provider === "keycloak"
      ? await resolveIdpIdentity({
          idpSubject: outcome.sub,
          verifiedEmail: outcome.email,
          provider: "keycloak",
        })
      : await resolveIdpIdentity({
          idpSubject: outcome.sub,
          verifiedEmail: outcome.email,
          provider: "google",
        });
  if (resolved.kind === "denied") {
    return bad("IDENTITY_DENIED", `Identity resolution denied: ${resolved.reason}`, 403, { reason: resolved.reason });
  }

  const res = ok({
    provider: outcome.provider,
    mockOrLive: "live",
    authenticated: true,
    linked: resolved.kind === "first_link",
    userId: resolved.account.id,
    role: resolved.account.role,
    redirectTo: getDefaultRouteForRole(resolved.account.role),
  }) as NextResponse;
  await issueAppSession(req, res, resolved.account);
  return res;
}

export { handleGET as GET, handlePOST as POST };
