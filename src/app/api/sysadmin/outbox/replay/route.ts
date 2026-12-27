// src/app/api/sysadmin/outbox/replay/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/sysadmin/outbox/replay — replay a single DEAD_LETTER outbox event
// or all of them. Each replay resets attempts + clears last_error + sets
// status PENDING so the relay retries the exponential backoff.
//
// Honesty contract (P0 fix): this route reports the ACTUAL affected-row count.
// It never claims a replay occurred when the UPDATE matched 0 rows, surfaces
// DB failures as 500 (never a fake 200), requires step-up re-authentication
// (state-changing DB mutation), and audits the initiating sysadmin.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

export interface OutboxReplayBody {
  mode: "all" | "one";
  outboxId?: string;
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  // Defense in depth: withMutationGuard already enforces requiredRole, but we
  // keep the explicit check so the handler is safe if ever reused unguarded.
  if (auth.role !== "sysadmin") return fail("FORBIDDEN", "Outbox replay requires sysadmin.", 403);

  const body = (await req.json().catch(() => ({}))) as OutboxReplayBody;
  const { mode, outboxId } = body;

  if (mode !== "all" && mode !== "one") {
    return fail("BAD_REQUEST", "mode must be 'all' or 'one'.", 400);
  }
  if (mode === "one" && !outboxId) {
    return fail("MISSING_BODY", "outboxId required for mode=one.", 400);
  }

  try {
    if (mode === "one") {
      // Single-statement UPDATE is atomic; rowCount is the ground truth for
      // whether an event was actually re-queued.
      const res = await query(
        `UPDATE public.domain_outbox
            SET status = 'PENDING', attempts = 0, last_error = NULL, next_retry_at = NOW(), updated_at = NOW()
          WHERE id = $1 AND status = 'DEAD_LETTER'`,
        [outboxId],
      );
      const replayed = res.rowCount ?? 0;
      await addAudit({
        action: "sysadmin.outbox.replay",
        userId: auth.userId,
        role: auth.role,
        details: { mode: "one", outboxId, replayed },
      });
      return ok({
        replayed,
        mode,
        outboxId,
        note:
          replayed > 0
            ? "DEAD_LETTER event reset to PENDING — relay will retry."
            : "No DEAD_LETTER event matched — nothing was replayed.",
      });
    }

    // mode = "all"
    const res = await query(
      `UPDATE public.domain_outbox
          SET status = 'PENDING', attempts = 0, last_error = NULL, next_retry_at = NOW(), updated_at = NOW()
         WHERE status = 'DEAD_LETTER' RETURNING 1`,
    );
    const replayed = res.rowCount ?? 0;
    await addAudit({
      action: "sysadmin.outbox.replay",
      userId: auth.userId,
      role: auth.role,
      details: { mode: "all", replayed },
    });
    return ok({
      replayed,
      mode,
      note: `DEAD_LETTER events reset to PENDING (${replayed} replayed).`,
    });
  } catch (err) {
    // Surface the failure — never report a replay that did not happen.
    log.error({ msg: "sysadmin.outbox.replay.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Outbox replay failed. No events were re-queued.", 500);
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_outbox_replay", maxRequests: 10 },
});