import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/muster/[id]/checkin — field check-off for a single person.
 * Body: { person_id, status: "SAFE" | "NEEDS_ASSISTANCE", assembly_point?, checked_by? }
 * Allowed roles: OPERATOR, SUPERVISOR, HOD, ADMIN, PRINCIPAL.
 */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const musterId = req.nextUrl.pathname.split("/").slice(-2, -1)[0];
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const pid = String(body.person_id ?? "");
  const status = String(body.status ?? "SAFE").toUpperCase();
  if (!["SAFE","NEEDS_ASSISTANCE","UNACCOUNTED"].includes(status)) {
    return fail("VALIDATION", "status must be SAFE|NEEDS_ASSISTANCE|UNACCOUNTED", 400);
  }
  const allowed = ["operator","supervisor","hod","admin","principal"];
  if (!allowed.includes(ctx.auth.role)) {
    return fail("FORBIDDEN", "muster check-in requires operator|supervisor|hod|admin|principal", 403);
  }
  const result = await withOutboxTransaction(
    async (tx) => {
      const r = await tx.query(
        `UPDATE public.muster_roll_entries
            SET status = $1, assembly_point = $2, checked_by = $3, checked_at = NOW()
          WHERE muster_id = $4::uuid AND person_id = $5::uuid
          RETURNING status, person_id::text`,
        [status, String(body.assembly_point ?? null), ctx.auth.userId, musterId, pid],
      );
      if (r.rows.length === 0) throw new Error(`no muster entry for ${pid} in ${musterId}`);
      // Re-tally counts.
      const tally = await tx.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'SAFE') AS safe,
           COUNT(*) FILTER (WHERE status = 'NEEDS_ASSISTANCE') AS needs,
           COUNT(*) FILTER (WHERE status = 'UNACCOUNTED') AS unacc
         FROM public.muster_roll_entries WHERE muster_id = $1::uuid`,
        [musterId],
      );
      await tx.query(
        `UPDATE public.muster_events
            SET safe_count = $2, needs_assistance_count = $3
          WHERE id = $1::uuid`,
        [musterId, tally.rows[0].safe, tally.rows[0].needs],
      );
      return { checked: r.rows[0].person_id, status, tally: tally.rows[0] };
    },
    undefined,
    undefined,
    {
      tenantId: "cej",
      actorId: ctx.auth.userId,
      actorRole: ctx.auth.role,
      actionKey: "muster_checkin",
      isNotedAudit: status === "NEEDS_ASSISTANCE",
      reason: status === "NEEDS_ASSISTANCE" ? "person flagged needs assistance" : undefined,
      payloadSnapshot: { musterId, personId: pid, status, assemblyPoint: body.assembly_point },
    },
  );
  return ok(result);
}

export const POST = withMutationGuard(handlePost, {});
