import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail, ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/movements/feed — unified ledger-derived events + 24h heatmap buckets. */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const gate = url.searchParams.get("gate");
  const hour = url.searchParams.get("hour");
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  try {
    const events = await query<{ person_id: string; candidate_type: string; department_code: string | null; first_in_at: string | null; last_out_at: string | null; last_location_id: string | null; compliance_state: string }>(
      `SELECT person_id::text, candidate_type, department_code, first_in_at::text, last_out_at::text, last_location_id, compliance_state
       FROM public.daily_face_time_ledger WHERE ledger_date = $1::date
         AND ($2::text IS NULL OR last_location_id = $2)
       ORDER BY last_punch_at DESC NULLS LAST LIMIT 500`,
      [date, gate],
    );

    const heatmap = await query<{ gate: string; hour: number; count: number }>(
      `SELECT COALESCE(last_location_id, 'unknown') AS gate,
              EXTRACT(HOUR FROM punch) AS hour, COUNT(*)::int AS count
       FROM (
         SELECT last_location_id, first_in_at AS punch FROM public.daily_face_time_ledger WHERE ledger_date = $1::date AND first_in_at IS NOT NULL
         UNION ALL
         SELECT last_location_id, last_out_at AS punch FROM public.daily_face_time_ledger WHERE ledger_date = $1::date AND last_out_at IS NOT NULL
       ) s GROUP BY 1, 2 ORDER BY 1, 2`,
      [date],
    );

    return ok({ events: events.rows, heatmap: heatmap.rows, filters: { gate, hour, date }, freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
  } catch (err) {
    log.error({ msg: "movements.feed.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load movement feed.", 500);
  }
}

export const GET = withAuthorization(handleGet, {});
