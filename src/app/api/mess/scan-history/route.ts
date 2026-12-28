import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/mess/scan-history?session_id=&counter_id=
 *
 * Recent scan events for the mess attendance station. The scanner UI polls
 * this to show the operator the last scans at their counter so they can
 * confirm what was already recorded.
 */
async function handleGet(req: Request, { auth }: { auth: AuthContext }) {
  try {
    const url = new URL(req.url);
    const sessionId = url.searchParams.get("session_id") ?? "";
    const counterId = url.searchParams.get("counter_id") ?? "";
    const limit = Math.min(Number(url.searchParams.get("limit") ?? "15"), 50);

    const { rows } = await query(
      `SELECT mse.scanned_at AS timestamp,
              mse.outcome,
              mse.reason_text,
              u.unique_id AS roll_no,
              u.name AS student_name
         FROM public.mess_scan_events mse
         LEFT JOIN public.users u ON u.id = mse.student_id
        WHERE ($1::uuid IS NULL OR mse.session_id = $1::uuid)
          AND ($2::uuid IS NULL OR mse.counter_id = $2::uuid)
        ORDER BY mse.scanned_at DESC
        LIMIT $3`,
      [sessionId || null, counterId || null, limit]
    );

    return ok({ rows });
  } catch (err) {
    return NextResponse.json({ success: false, error: "Failed to load scan history" }, { status: 500 });
  }
}

export const GET = withAuthorization(withRateLimit(handleGet), {
  requiredRole: ["operator", "caretaker", "hostel_manager", "admin", "sysadmin"],
});
