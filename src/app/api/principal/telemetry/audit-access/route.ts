// src/app/api/principal/telemetry/audit-access/route.ts
// GET  /api/principal/telemetry/audit-access — recent audit activity from
//      public.audit_logs and noted TELEMETRY_AUDIT_ACCESS entries in
//      public.audit_trail.
// POST /api/principal/telemetry/audit-access — writes an immutable Noted
//      audit record into public.audit_trail and returns the token consumed
//      by src/lib/middleware/spatial-privacy.ts for live H0201 / >30m GPS.
// Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

const ACTION_KEY = "TELEMETRY_AUDIT_ACCESS";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const [logs, trail] = await Promise.all([
      query<{
        id: string;
        action: string;
        user_id: string | null;
        user_name: string | null;
        user_role: string | null;
        details: unknown;
        ip_address: string | null;
        timestamp: string;
      }>(
        `SELECT id::text AS id, action, user_id::text AS user_id, user_name,
                user_role, details, ip_address, timestamp::text AS timestamp
           FROM public.audit_logs
          ORDER BY timestamp DESC
          LIMIT 100`,
      ),
      query<{
        id: string;
        actor_id: string | null;
        actor_role: string | null;
        action_key: string;
        reason: string | null;
        payload_snapshot: unknown;
        created_at: string;
      }>(
        `SELECT id::text AS id, actor_id::text AS actor_id, actor_role,
                action_key, reason, payload_snapshot, created_at::text AS created_at
           FROM public.audit_trail
          WHERE action_key = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [ACTION_KEY],
      ),
    ]);

    const auditAccess = logs.rows.map((r) => ({
      id: r.id,
      action: r.action,
      actor: r.user_name ?? r.user_id,
      actorRole: r.user_role,
      resource: r.details,
      ipAddress: r.ip_address,
      timestamp: r.timestamp,
    }));

    return ok({
      auditAccess,
      count: auditAccess.length,
      trail: trail.rows,
    });
  } catch (err) {
    console.error("principal/telemetry/audit-access GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load audit access telemetry.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = (await req.json().catch(() => null)) as {
      reason?: unknown;
      layer?: unknown;
    } | null;
    const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
    if (reason.length < 8) {
      return fail("VALIDATION_ERROR", "reason is required (min 8 characters)", 400);
    }
    const layer = typeof body?.layer === "string" ? body.layer.slice(0, 64) : null;
    const token = crypto.randomUUID();

    const { rows } = await query<{ id: string; created_at: string }>(
      `INSERT INTO public.audit_trail
         (actor_id, actor_role, action_key, is_noted_audit, reason, payload_snapshot)
       VALUES ($1::uuid, $2, $3, TRUE, $4, $5::jsonb)
       RETURNING id::text AS id, created_at::text AS created_at`,
      [
        ctx.auth.userId,
        ctx.auth.role,
        ACTION_KEY,
        reason,
        JSON.stringify({ token, layer, requestedAt: new Date().toISOString() }),
      ],
    );

    return ok({
      token,
      actionKey: ACTION_KEY,
      isNotedAudit: true,
      reason,
      layer,
      auditId: rows[0]?.id ?? null,
      createdAt: rows[0]?.created_at ?? new Date().toISOString(),
    });
  } catch (err) {
    console.error("principal/telemetry/audit-access POST:", err);
    return fail("INTERNAL_ERROR", "Failed to record audit access.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["principal"],
  rateLimit: { keyPrefix: "principal-telemetry-audit-access", maxRequests: 20, windowMs: 60_000 },
});
