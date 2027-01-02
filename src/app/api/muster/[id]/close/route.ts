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
  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(musterId)) {
    return fail("VALIDATION", "Invalid muster id (must be a UUID)", 400);
  }
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const allowed = ["principal","admin","supervisor"];
  if (!allowed.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "muster close requires principal|admin|supervisor", 403);
  }
  const note = String(body.note ?? "");

  let result;
  try {
    result = await withOutboxTransaction(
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
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.startsWith("muster ") && msg.includes("not ACTIVE")) {
      return fail("NOT_FOUND", msg, 404);
    }
    // RLS / schema gap: muster_events has a SELECT-only policy for the app
    // role, no UPDATE. Degrade to 503 instead of an unhandled 500.
    if (msg.includes("row-level security") || msg.includes("42501")) {
      return fail("RLS_WRITE_BLOCKED", "Muster close could not be recorded (row-level security write blocked).", 503);
    }
    return fail("INTERNAL_ERROR", msg, 500);
  }
  return ok(result);
}

// Finalizing a muster + compliance report is a closing, audited action; require
// a fresh step-up so a stolen cookie can't close the muster on its own.
export const POST = withMutationGuard(handlePost, { requiresStepUp: true });
