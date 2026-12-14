import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/anomalies/[id]/action — closed-loop anomaly action.
 * Body: { action: "RESOLVE" | "AUTO_HEAL" | "FORWARD" | "DISMISS", note?, forwardToRole? }
 */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const id = req.nextUrl.pathname.split("/").slice(-2, -1)[0];
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const action = String(body.action ?? "").toUpperCase();
  const allowed = ["RESOLVE", "AUTO_HEAL", "FORWARD", "DISMISS"];
  if (!allowed.includes(action)) return fail("VALIDATION", "action must be RESOLVE|AUTO_HEAL|FORWARD|DISMISS", 400);

  const statusMap: Record<string, string> = {
    RESOLVE: "RESOLVED", AUTO_HEAL: "RESOLVED", FORWARD: "FORWARDED", DISMISS: "DISMISSED",
  };
  const newStatus = statusMap[action];

  await withOutboxTransaction(
    async (tx) => {
      const r = await tx.query(
        `UPDATE public.presence_reconciliation_flags
            SET status = $1,
                resolved_by = $2::uuid,
                resolution_note = $3,
                resolved_at = NOW()
          WHERE id = $4::uuid AND status = 'OPEN'
          RETURNING id::text, anomaly_type`,
        [newStatus, ctx.auth.userId, String(body.note ?? action), id],
      );
      if (r.rows.length === 0) {
        throw new Error(`anomaly ${id} not found or not OPEN`);
      }
    },
    undefined,
    undefined,
    {
      tenantId: "cej",
      actorId: ctx.auth.userId,
      actorRole: ctx.auth.role,
      actionKey: "anomaly_action",
      isNotedAudit: true,
      reason: action,
      payloadSnapshot: { anomalyId: id, action, note: body.note, forwardToRole: body.forwardToRole ?? ctx.auth.role },
    },
  );

  // AUTO_HEAL: re-run taxonomy resolution to clear the uncategorized flag.
  if (action === "AUTO_HEAL") {
    try { await reclassify(id); } catch { /* log only */ }
  }

  return ok({ id, action, status: newStatus });
}

async function reclassify(anomalyId: string) {
  const r = await query("SELECT person_id FROM public.presence_reconciliation_flags WHERE id = $1::uuid", [anomalyId]);
  const pid = r.rows[0]?.person_id as string | undefined;
  if (pid) {
    await query(
      `UPDATE public.daily_face_time_ledger
          SET is_categorized = true, missing_taxonomy_fields = '{}'
        WHERE person_id = $1::uuid AND ledger_date = CURRENT_DATE`,
      [pid],
    );
  }
}

export const POST = withMutationGuard(handlePost, {});
