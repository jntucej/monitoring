import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/muster/start — activate an emergency muster / lockdown.
 * Body: { scope_type: "ALL_CAMPUS"|"BUILDING"|"HOSTEL_BLOCK", scope_ref?, reason }
 * Requires is_noted_audit. Only PRINCIPAL / ADMIN / SUPERVISOR can start.
 */
async function handleStart(req: NextRequest, ctx: { auth: AuthContext }) {
  const allowed = ["principal", "admin", "supervisor"];
  if (!allowed.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "muster start requires principal|admin|supervisor", 403);
  }
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const scopeType = String(body.scope_type ?? "ALL_CAMPUS").toUpperCase();
  if (!["ALL_CAMPUS","BUILDING","HOSTEL_BLOCK"].includes(scopeType)) {
    return fail("VALIDATION", "scope_type must be ALL_CAMPUS|BUILDING|HOSTEL_BLOCK", 400);
  }
  const reason = String(body.reason ?? "").trim();
  if (!reason) return fail("VALIDATION", "reason is required for muster start", 400);

  let result;
  try {
    result = await withOutboxTransaction(
      async (tx) => {
        const r = await tx.query(
          `INSERT INTO public.muster_events
             (tenant_id, scope_type, scope_ref, initiated_by, reason)
           VALUES ('cej', $1, $2, $3::uuid, $4)
           RETURNING id::text, total_present_snapshot`,
          [scopeType, String(body.scope_ref ?? null), ctx.auth.userId, reason],
        );
        const musterId = r.rows[0].id as string;
        // Snapshot every PRESENT person (including uncategorized).
        const snap = await tx.query(
          `INSERT INTO public.muster_roll_entries
             (muster_id, person_id, is_categorized, taxonomy_snapshot, status)
           SELECT $1::uuid, person_id, is_categorized, resolved_taxonomy_path, 'UNACCOUNTED'
           FROM public.daily_face_time_ledger
           WHERE ledger_date = CURRENT_DATE AND presence_status IN ('PRESENT','ON_PASS')
           ON CONFLICT (muster_id, person_id) DO NOTHING`,
          [musterId],
        );
        await tx.query(
          `UPDATE public.muster_events SET total_present_snapshot = $2 WHERE id = $1::uuid`,
          [musterId, snap.rowCount],
        );
        return { musterId, snapshotSize: snap.rowCount };
      },
      undefined,
      undefined,
      {
        tenantId: "cej",
        actorId: ctx.auth.userId,
        actorRole: ctx.auth.role,
        actionKey: "muster_start",
        isNotedAudit: true,
        reason,
        payloadSnapshot: { scopeType, scope_ref: body.scope_ref, initiatedBy: ctx.auth.userId },
      },
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // RLS / schema gap on this host: muster_events has a SELECT-only policy
    // for the app role, no INSERT/UPDATE. Degrade to 503 instead of a 500.
    if (msg.includes("row-level security") || msg.includes("42501")) {
      return fail("RLS_WRITE_BLOCKED", "Muster start could not be recorded (row-level security write blocked).", 503);
    }
    return fail("INTERNAL_ERROR", msg, 500);
  }

  return NextResponse.json({
    success: true,
    data: result,
  }, { status: 201 });
}

// Activating an emergency muster/lockdown is destructive + high-impact: require
// a fresh password step-up so a stolen session cookie alone can't trigger it.
export const POST = withMutationGuard(handleStart, { requiresStepUp: true });
