// /api/admin/consent/overrides
// Privacy/consent rework: admin-level per-scope override that governs the
// student self-service toggle.
//
//   GET  — current override state per scope.
//   POST — set an override for a scope:
//     { scope, enforced: false }  → students CANNOT grant that scope
//     { scope, force_grant: true} → scope is force-granted; students CANNOT revoke
//     { scope, enforced: true, force_grant: false } → clear (student self-service restored)
//
// The student side (/api/me/consent) consults these rows on every grant and
// revoke, so the admin OFF wins over the student's own toggle.
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

interface OverrideRow {
  scope: string;
  enforced: boolean;
  force_grant: boolean;
  note: string | null;
  updated_at: string;
}

async function handleGet(_req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const { rows } = await query<OverrideRow>(
    `SELECT scope, enforced, force_grant, note, updated_at::text
       FROM public.consent_scope_override ORDER BY scope`,
  );
  return ok({ overrides: rows });
}

async function handlePost(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  const body = (await req.json().catch(() => ({}))) as {
    scope?: string;
    enforced?: boolean;
    force_grant?: boolean;
    note?: string;
  };
  const scope = (body.scope ?? "").trim();
  if (!scope) return fail("VALIDATION_ERROR", "scope is required", 400);

  const enforced = body.enforced ?? true;
  const forceGrant = body.force_grant ?? false;
  // Admin OFF (enforced=false) and force-grant are mutually exclusive states.
  if (!enforced && forceGrant) {
    return fail("VALIDATION_ERROR", "A scope cannot be both switched off and force-granted", 400);
  }

  await query(
    `INSERT INTO public.consent_scope_override (scope, enforced, force_grant, note, updated_by, updated_at)
     VALUES ($1, $2, $3, $4, $5::uuid, now())
     ON CONFLICT (scope) DO UPDATE
       SET enforced = EXCLUDED.enforced,
           force_grant = EXCLUDED.force_grant,
           note = EXCLUDED.note,
           updated_by = EXCLUDED.updated_by,
           updated_at = now()`,
    [scope, enforced, forceGrant, body.note ?? null, auth.userId],
  );

  // Clearing an override (enforced + !force_grant) removes the row so the
  // student side sees "no override".
  if (enforced && !forceGrant) {
    await query(`DELETE FROM public.consent_scope_override WHERE scope = $1`, [scope]);
  }

  await addAudit({
    action: "CONSENT_OVERRIDE_SET",
    userId: auth.userId,
    role: auth.role,
    details: { scope, enforced, force_grant: forceGrant },
  });

  return ok({ scope, enforced, force_grant: forceGrant, applied: true });
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/consent/overrides",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin_consent_overrides", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/admin/consent/overrides",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  csrf: true,
  rateLimit: { keyPrefix: "admin_consent_overrides_write", maxRequests: 20, windowMs: 60_000 },
});
