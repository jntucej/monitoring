import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

const CONSENT_DEFS = [
  {
    scope: "core_service",
    label: "Campus services",
    description:
      "You agree to MyCampus recording entry/exit at campus gates for safety and attendance.",
    required: true,
    version: "1.0",
  },
  {
    scope: "guardian_notifications",
    label: "Guardian notifications",
    description:
      "Allow MyCampus to notify your guardian about leave, medical, and emergency events. Routine daily outings are not reported.",
    required: false,
    version: "1.0",
  },
  {
    scope: "biometric_verification",
    label: "Biometric verification",
    description:
      "Allow fingerprint or face verification at gates. You can always use your ID card instead.",
    required: false,
    version: "1.0",
  },
];

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const { rows } = await query<{ scope: string; granted_at: string | null; version: string }>(
      `SELECT scope, granted_at, version
       FROM consent_records
       WHERE user_id = $1 AND revoked_at IS NULL`,
      [auth.userId],
    );
    const active = new Map(rows.map((r) => [r.scope, r]));

    const { rows: overrideRows } = await query<{
      scope: string; enforced: boolean; force_grant: boolean;
    }>(
      `SELECT scope, enforced, force_grant FROM public.consent_scope_override`,
    );
    const overrides = new Map(overrideRows.map((o) => [o.scope, o]));

    return ok({
      consents: CONSENT_DEFS.map((def) => {
        const row = active.get(def.scope);
        const ov = overrides.get(def.scope);
        // What the admin override does to the student's toggle:
        //   canGrant   — false when the admin switched the scope OFF
        //   canRevoke  — false when the admin force-granted the scope
        const canGrant = !(ov && !ov.enforced);
        const canRevoke = !ov?.force_grant;
        return {
          ...def,
          granted: !!row,
          grantedAt: row?.granted_at ?? null,
          adminOverride: {
            enforced: ov?.enforced ?? true,
            forceGrant: ov?.force_grant ?? false,
            canGrant,
            canRevoke,
          },
        };
      }),
    });
  } catch (e) {
    return fail("DB_ERROR", (e as Error).message, 500);
  }
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  try {
    const body = await req.json().catch(() => ({}));
    const { scope, granted } = body as { scope?: string; granted?: boolean };

    if (!scope || typeof granted !== "boolean") {
      return fail("BAD_REQUEST", "scope and granted are required.", 400);
    }
    const def = CONSENT_DEFS.find((d) => d.scope === scope);
    if (!def) {
      return fail("BAD_REQUEST", `Unknown scope: ${scope}`, 400);
    }

    // Admin-level override governs the student's self-service toggle:
    //   admin OFF (enforced=false)   -> student cannot grant
    //   admin force-grant            -> student cannot revoke
    //   no override row              -> student keeps full control
    const { rows: overrideRows } = await query<{ enforced: boolean; force_grant: boolean }>(
      `SELECT enforced, force_grant FROM public.consent_scope_override WHERE scope = $1`,
      [scope],
    );
    const ov = overrideRows[0];
    if (granted && ov && !ov.enforced) {
      return fail(
        "ADMIN_OVERRIDE",
        "This consent has been switched off by the administration. Contact IT to change it.",
        403,
      );
    }
    if (!granted && ov?.force_grant) {
      return fail(
        "ADMIN_OVERRIDE",
        "This consent is mandatory and cannot be withdrawn by you.",
        403,
      );
    }
    if (def.required && !granted) {
      return fail(
        "FORBIDDEN",
        "This consent is required to use MyCampus. Contact IT to close your account.",
        403,
      );
    }

    if (granted) {
      await query(
        `UPDATE consent_records
         SET revoked_at = NOW()
         WHERE user_id = $1 AND scope = $2 AND revoked_at IS NULL`,
        [auth.userId, scope],
      );
      await query(
        `INSERT INTO consent_records (user_id, scope, version, granted_at)
         VALUES ($1, $2, $3, NOW())`,
        [auth.userId, scope, def.version],
      );
    } else {
      await query(
        `UPDATE consent_records
         SET revoked_at = NOW()
         WHERE user_id = $1 AND scope = $2 AND revoked_at IS NULL`,
        [auth.userId, scope],
      );
    }

    await addAudit({
      action: granted ? "CONSENT_GRANTED" : "CONSENT_WITHDRAWN",
      userId: auth.userId,
      role: auth.role,
      details: { scope, version: def.version },
    });

    return ok({ scope, granted });
  } catch (e) {
    return fail("DB_ERROR", (e as Error).message, 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/me/consent",
  auth: "user",
  rateLimit: {
  windowMs: 60_000,
  maxRequests: 30,
},
});
export const POST = withMutationGuard(handlePost, {rateLimit: {
  windowMs: 60_000,
  maxRequests: 20,
}});
