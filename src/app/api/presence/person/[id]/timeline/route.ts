import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail, ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/presence/person/[id]/timeline — single candidate daily movement + presence + flags. */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const parts = req.nextUrl.pathname.split("/");
  const id = parts[parts.indexOf("person") + 1];
  const date = new URL(req.url).searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  try {
    const ledger = await query(
      `SELECT * FROM public.daily_face_time_ledger WHERE person_id = $1::uuid AND ledger_date = $2::date`,
      [id, date],
    );
    const flags = await query(
      `SELECT id::text, anomaly_type, severity, status, created_at::text FROM public.presence_reconciliation_flags
       WHERE person_id = $1::uuid AND flag_date = $2::date`,
      [id, date],
    );
    const movementLogs = await query(
      `SELECT id::text, direction, reason, location_id::text, location_name, operator_id::text, operator_name,
              timestamp::text, is_manual, is_correction, original_log_id::text, correction_reason
         FROM public.movement_logs
        WHERE user_id = $1::uuid AND timestamp::date = $2::date
        ORDER BY timestamp ASC`,
      [id, date],
    );

    return ok({ personId: id, date, ledger: ledger.rows, flags: flags.rows, movementLogs: movementLogs.rows, freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
  } catch (err) {
    log.error({ msg: "presence.timeline.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load person timeline.", 500);
  }
}

export const GET = withAuthorization(handleGet, {});
