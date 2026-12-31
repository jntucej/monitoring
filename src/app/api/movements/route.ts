import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail, ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/movements — movement-log query by user, location, and range.
 *
 * Query params:
 *   - userId:     restrict to one user's movement log rows.
 *   - locationId: restrict to one location/gate.
 *   - limit:      max rows (default 50, cap 500).
 *
 * Returns the most recent `limit` rows, ordered by timestamp DESC.
 * Authority roles (hod, admin, sysadmin, principal, etc.) may query any
 * user; students see only their own rows.
 */
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const url = new URL(req.url);
  const userId = url.searchParams.get("userId");
  const locationId = url.searchParams.get("locationId");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 50), 500);

  const isAuthority = !["student", "guardian", "parent", "visitor"].includes(auth.role);
  const targetUserId = isAuthority ? userId : auth.userId;

  if (!targetUserId) {
    return ok({ data: [] });
  }

  const params: unknown[] = [targetUserId];
  let where = "user_id = $1";
  if (locationId) {
    params.push(locationId);
    where += ` AND location_id = $${params.length}`;
  }
  params.push(limit);

  try {
    const { rows } = await query<{
      id: string;
      user_id: string;
      direction: string;
      reason: string | null;
      location_id: string | null;
      location_name: string | null;
      operator_id: string | null;
      operator_name: string | null;
      timestamp: string;
      is_manual: boolean;
      category: string | null;
      event_type: string | null;
    }>(
      `SELECT id, user_id, direction, reason, location_id, location_name,
              operator_id, operator_name, timestamp, is_manual, category, event_type
         FROM public.movement_logs
        WHERE ${where}
        ORDER BY timestamp DESC
        LIMIT $${params.length}`,
      params,
      { currentUserId: auth.userId, currentRole: auth.role },
    );

    return ok({ data: rows });
  } catch (err) {
    log.error({ msg: "movements.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load movement logs.", 500);
  }
}

export const GET = withAuthorization(handleGet);
