import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import type { AuthContext } from "@/lib/authContext";

/** POST /api/reconciliation/anomalies/[id]/action — resolve/dismiss/forward with audit + outbox. */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = req.nextUrl.pathname.split("/").slice(-2, -1)[0];
  const body = await req.json().catch(() => ({}));
  const action = (body.action as string) ?? "resolve";
  const status = action === "dismiss" ? "DISMISSED" : action === "forward" ? "FORWARDED" : "RESOLVED";
  const rows = await withOutboxTransaction(
    async (tx) => {
      const r = await tx.query(
        `UPDATE public.presence_reconciliation_flags
            SET status = $1, resolved_by = $2::uuid, resolution_note = $3, resolved_at = NOW()
          WHERE id = $4::uuid RETURNING id::text, person_id::text, anomaly_type`,
        [status, ctx.auth.userId, body.note ?? null, id],
      );
      return r.rows;
    },
    { tenantId: "cej", eventType: `RECONCILIATION_${action.toUpperCase()}`, payload: { id, action, actor: ctx.auth.userId } },
    undefined,
    { tenantId: "cej", actorId: ctx.auth.userId, actorRole: ctx.auth.role, actionKey: `reconciliation.${action}`, payloadSnapshot: { id, action, note: body.note } },
  );
  if (!rows || rows.length === 0) return fail("NOT_FOUND", "anomaly not found", 404);
  return ok({ rows, freshnessTs: new Date().toISOString() });
}

export const POST = withMutationGuard(handlePost, {});
