import { withIamAuth } from "@/lib/identity/authz";
import { ok } from "@/lib/identity/envelope";
import { AUTH_MODE_EFFECTIVE } from "@/lib/identity/services";

export const dynamic = "force-dynamic";

// Module index — lists the identity API surface.
async function handleGET() {
  return ok({
    module: "college-identity",
    version: "v1",
    authMode: AUTH_MODE_EFFECTIVE,
    endpoints: [
      "GET /auth/config",
      "GET /auth/session",
      "POST /auth/login/mock",
      "POST /auth/logout",
      "GET /auth/providers",
      "GET /auth/oidc/callback",
      "POST /auth/identity/match",
      "GET/POST /users",
      "GET/PATCH /users/:id",
      "POST /users/:id/activate|deactivate|suspend",
      "GET/POST /users/:id/roles",
      "DELETE /users/:id/roles/:roleId",
      "GET /users/:id/identities",
      "POST /users/:id/identities/link",
      "DELETE /users/:id/identities/:identityId",
      "GET /users/:id/sessions",
      "POST /users/:id/sessions/revoke",
      "POST /provisioning/imports/validate|preview|commit",
      "GET /provisioning/imports[/:id[ /errors]]",
      "POST /provisioning/bulk-update/preview|commit",
      "POST /provisioning/sync/preview|commit",
      "GET/POST /roles",
      "GET/PATCH /roles/:id",
      "GET /permissions",
      "POST /roles/:id/permissions",
      "GET /roles/:id/users",
      "GET /providers",
      "GET/PATCH /providers/:id",
      "POST /providers/:id/validate|test-connection|enable|disable",
      "GET /sessions/:id",
      "POST /sessions/:id/revoke",
      "POST /sessions/revoke-all",
      "GET /audit/events[/:id]",
      "GET /audit/export",
      "GET /dashboard/summary|activity|security",
    ],
  });
}

export const GET = withIamAuth("view_users", handleGET);
