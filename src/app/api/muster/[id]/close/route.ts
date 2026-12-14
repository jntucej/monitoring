import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/muster/[id]/close — finalize a muster with a compliance report.
 * Body: { note? }
 * Allowed: PRINCIPAL / ADMIN / SUPERVISOR.
 */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const musterId = req.nextUrl.pathname.split("/").slice(-2, -1)[0];
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const allowed = ["principal","admin","supervisor"];
  if (!allowed.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "muster close requires principal|admin|supervisor", 403);
  }
  const note = String(body.note ?? "");

  const result = await withOutboxTransaction(
    async (tx) => {
      const r = await tx.query(
        `UPDATE public.muster_events SET status = 'ALL_CLEAR', closed_at = NOW()
          WHERE id = $1::uuid AND status = 'ACTIVE'
          RETURNING id::text, total_present_snapshot, safe_count, needs_assistance_count, started_at, closed_at`,
        [musterId],
      );
      if (r.rows.length === 0) throw new Error(`muster ${musterId} not ACTIVE`);
      return r.rows[0];
    },
    undefined,
    undefined,
    {
      tenantId: "cej",
      actorId: ctx.auth.userId,
      actorRole: ctx.auth.role,
      actionKey: "muster_close",
      isNotedAudit: true,
      reason: note || "muster closed",
      payloadSnapshot: { musterId, note },
    },
  );
  return ok(result);
}

// Finalizing a muster + compliance report is a closing, audited action; require
// a fresh step-up so a stolen cookie can't close the muster on its own.
export const POST = withMutationGuard(handlePost, { requiresStepUp: true });
