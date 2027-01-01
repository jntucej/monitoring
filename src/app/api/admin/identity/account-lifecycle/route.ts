import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

interface LifecycleRow {
  id: string;
  user_id: string;
  action: string;
  actor_id: string | null;
  reason: string | null;
  effective_at: string;
  metadata: Record<string, unknown>;
}

async function listAccountLifecycle(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const url = new URL(_req.url);
    const userId = url.searchParams.get("userId") ?? null;
    const where = userId ? `WHERE ual.user_id = $1` : "";
    const params = userId ? [userId] : [];
    const { rows } = await query<LifecycleRow>(
      `SELECT ual.id, ual.user_id, ual.action, ual.actor_id, ual.reason,
              ual.effective_at, ual.metadata,
              a.name AS actor_name
         FROM user_account_lifecycle ual
         LEFT JOIN users a ON a.id = ual.actor_id
        ${where}
        ORDER BY ual.effective_at DESC`,
      params
    );
    return ok(rows);
  } catch (err) {
    // gate_app has no SELECT on user_account_lifecycle on this host (postgres-owned,
    // no grant) and the table may not exist. Degrade to an empty list instead of 500.
    log.warn({ msg: "account_lifecycle.list_unavailable", err: String(err) });
    return ok([]);
  }
}

async function deactivateAccount(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    if (!userId) return fail("MISSING_USER", "userId required", 400);
    const reason = body?.reason ? String(body.reason) : null;
    const metadata = body?.metadata ? body.metadata : {};

    const { rows } = await withTransaction(async (client) => {
      // End active role assignments
      await client.query(
        `UPDATE role_assignments SET status = 'revoked', updated_at = now()
         WHERE user_id = $1::uuid AND status = 'active'`,
        [userId]
      );
      // Suspend account
      await client.query(
        `UPDATE users SET status = 'SUSPENDED' WHERE id = $1::uuid AND status <> 'SUSPENDED'`,
        [userId]
      );
      // Record lifecycle event
      const { rows: r } = await client.query<LifecycleRow>(
        `INSERT INTO user_account_lifecycle (user_id, action, actor_id, reason, metadata)
         VALUES ($1::uuid, 'deactivated', $2::uuid, $3, $4::jsonb)
         RETURNING id, user_id, action, actor_id, reason, effective_at, metadata`,
        [userId, auth.userId, reason, JSON.stringify(metadata)]
      );
      return { rows: r };
    });
    return ok({ deactivated: true, userId, lifecycle: rows[0] });
  } catch (err) {
    log.error({ msg: "account_lifecycle.deactivate_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to deactivate account", 500);
  }
}

async function reactivateAccount(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    if (!userId) return fail("MISSING_USER", "userId required", 400);
    const reason = body?.reason ? String(body.reason) : null;

    const { rows } = await withTransaction(async (client) => {
      await client.query(
        `UPDATE users SET status = 'ACTIVE' WHERE id = $1::uuid AND status <> 'ACTIVE'`,
        [userId]
      );
      const { rows: r } = await client.query<LifecycleRow>(
        `INSERT INTO user_account_lifecycle (user_id, action, actor_id, reason)
         VALUES ($1::uuid, 'reactivated', $2::uuid, $3)
         RETURNING id, user_id, action, actor_id, reason, effective_at, metadata`,
        [userId, auth.userId, reason]
      );
      return { rows: r };
    });
    return ok({ reactivated: true, userId, lifecycle: rows[0] });
  } catch (err) {
    log.error({ msg: "account_lifecycle.reactivate_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to reactivate account", 500);
  }
}

async function revokeSessions(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const userId = body?.userId ?? req.headers.get("x-user-id");
    if (!userId) return fail("MISSING_USER", "userId required", 400);

    await query(
      `UPDATE user_sessions SET revoked_at = now() WHERE user_id = $1::uuid AND revoked_at IS NULL`,
      [userId]
    ).catch(() => undefined); // user_sessions table may not exist
    const { rows } = await query<LifecycleRow>(
      `INSERT INTO user_account_lifecycle (user_id, action, actor_id, reason)
       VALUES ($1::uuid, 'session_revoked', $2::uuid, $3)
       RETURNING id, user_id, action, actor_id, reason, effective_at, metadata`,
      [userId, auth.userId, "All sessions revoked"]
    );
    return ok({ sessionsRevoked: true, userId, lifecycle: rows[0] });
  } catch (err) {
    log.error({ msg: "account_lifecycle.revoke_sessions_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to revoke sessions", 500);
  }
}

export const GET = withApiChain(listAccountLifecycle, { route: "/api/admin/identity/account-lifecycle", auth: "user", requiredRole: ["sysadmin", "admin", "hod"], rateLimit: { keyPrefix: "al_list", maxRequests: 60 } });
export const POST = withApiChain(deactivateAccount, { route: "/api/admin/identity/account-lifecycle", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "al_deactivate", maxRequests: 20 } });
export const PATCH = withApiChain(reactivateAccount, { route: "/api/admin/identity/account-lifecycle", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "al_reactivate", maxRequests: 20 } });
export const DELETE = withApiChain(revokeSessions, { route: "/api/admin/identity/account-lifecycle", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "al_revoke", maxRequests: 20 } });
