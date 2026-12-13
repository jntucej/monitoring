/**
 * Server-side authorization for /api/v1/identity/*.
 *
 * The identity console is an administrative capability, so every route except
 * the pre-auth ones (mock login, OIDC callback) requires an authenticated
 * institutional user AND one of the IAM permissions granted by
 * `iam-policy.ts`.
 *
 * Frontend guards (AuthGuard, hidden nav) are UX only. This wrapper is the
 * enforcement point: a caller who skips the UI and hits the endpoint directly
 * gets 401 without a valid session and 403 without the capability.
 *
 * Responses reuse the module envelope so the client surfaces the failure the
 * same way it surfaces any other identity error.
 */

import type { NextRequest } from "next/server";
import { requireAuthenticatedUser, type AuthContext } from "@/lib/authContext";
import { assertCsrf } from "@/lib/csrf";
import { forbidden, unauthorized } from "./envelope";
import { hasIamPermission, type IamPermission } from "./iam-policy";

export interface IamActor {
  userId: string;
  role: string;
  email?: string;
}

export interface IamRouteContext<TParams = Record<string, never>> {
  params: Promise<TParams>;
}

export type IamHandler<TParams = Record<string, never>> = (
  req: NextRequest,
  ctx: IamRouteContext<TParams>,
  actor: IamActor
) => Promise<Response> | Response;

export interface IamRouteOptions {
  /**
   * Enforce a same-origin CSRF check (`assertCsrf`) on mutating methods
   * (POST/PUT/PATCH/DELETE) after authentication + the IAM capability check.
   * Read-only routes leave this off. See `withIamMutation`.
   */
  csrf?: boolean;
}

function bearer(req: NextRequest): string {
  const raw = (req.headers.get("authorization") || "").trim();
  const match = raw.match(/^Bearer\s+(.+)$/i);
  if (match) return match[1].trim();
  // The app carries the access token in an httpOnly cookie; server-side fetch
  // calls send it automatically, so this is the normal path for the console.
  return req.cookies.get("access_token")?.value || raw;
}

function actorFrom(auth: AuthContext): IamActor {
  return { userId: auth.userId, role: auth.role, email: auth.email };
}

/**
 * Wrap a route handler with authentication, an IAM permission check, and
 * (optionally) a CSRF origin check for mutating methods.
 *
 * `permission: null` means "authenticated institutional user, no IAM grant
 * required" — used only for the caller's own session/logout endpoints.
 *
 * `opts.csrf` adds `assertCsrf(req)` after authN + the capability check, so a
 * cross-site forged POST/PUT/PATCH/DELETE is rejected even when the victim's
 * session cookie + IAM grant are valid. GET/HEAD/OPTIONS are exempt.
 */
export function withIamAuth<TParams = Record<string, never>>(
  permission: IamPermission | null,
  handler: IamHandler<TParams>,
  opts: IamRouteOptions = {}
): (req: NextRequest, ctx: IamRouteContext<TParams>) => Promise<Response> {
  const csrf = opts.csrf ?? false;
  return async (req, ctx) => {
    let auth: AuthContext;
    try {
      auth = await requireAuthenticatedUser(bearer(req));
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (/^ACCOUNT_INACTIVE:/.test(message)) {
        return forbidden("Account is not active");
      }
      return unauthorized("Sign in to use the identity module");
    }

    if (permission && !hasIamPermission(auth.role, permission)) {
      return forbidden(
        `The ${auth.role} role does not include the "${permission}" identity permission`
      );
    }

    // CSRF runs after the capability check so a cross-site forger without the
    // IAM grant already got a 403; this additionally blocks a forger who does
    // hold a valid session but sends the request cross-site.
    if (csrf) {
      const m = req.method.toUpperCase();
      if (m === "POST" || m === "PUT" || m === "PATCH" || m === "DELETE") {
        const blocked = assertCsrf(req);
        if (blocked) return blocked;
      }
    }

    return handler(req, ctx, actorFrom(auth));
  };
}

/**
 * Convenience wrapper for state-changing identity routes: `withIamAuth` with
 * the CSRF origin check baked in. Use for every POST/PUT/PATCH/DELETE identity
 * endpoint so a mutation is gated by authN + IAM capability + same-origin.
 * Read-only (GET) routes keep using plain `withIamAuth`.
 */
export function withIamMutation<TParams = Record<string, never>>(
  permission: IamPermission | null,
  handler: IamHandler<TParams>
): (req: NextRequest, ctx: IamRouteContext<TParams>) => Promise<Response> {
  return withIamAuth(permission, handler, { csrf: true });
}
