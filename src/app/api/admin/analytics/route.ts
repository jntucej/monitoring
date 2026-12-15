import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest) {
  const hours = Number(req.nextUrl.searchParams.get("hours") ?? 24);
  if (!Number.isFinite(hours) || hours <= 0) {
    return ok({ error: "hours must be a positive number" }, 400);
  }
  const { rows } = await query<{
    id: string; name: string; unique_id: string | null;
    check_in_at: string; purpose: string | null;
    hours_open: number;
  }>(
    `SELECT vl.id, u.name, u.unique_id, vl.check_in_at, vl.purpose,
           round(EXTRACT(EPOCH FROM (now() - vl.check_in_at)) / 3600.0) AS hours_open
     FROM public.visitor_logs vl
     JOIN public.users u ON u.id = vl.user_id
   WHERE vl.status = 'CHECKED_IN'
     AND vl.check_in_at < now() - ($1 || ' hours')::interval
   ORDER BY vl.check_in_at ASC`,
    [String(hours)],
  );
  const overstay = rows.map((r) => ({
    visitorLogId: r.id, name: r.name, roll: r.unique_id,
    checkedInAt: r.check_in_at, purpose: r.purpose, hoursOpen: r.hours_open,
  }));
  return ok({
    requestedBy: undefined,
    thresholdHours: hours,
    overstay,
    totalOverstayCount: overstay.length,
    activeOverstayCount: overstay.filter((o) => o.hoursOpen > 0).length,
    timestamp: new Date().toISOString(),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/analytics",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin_analytics", maxRequests: 60 },
});

// No POST: this endpoint is a read-only overstay report. The previous
// POST echoed the request body back with a fabricated id; removed rather
// than persisted, since there is no analytics-write table for it to own.
export const POST = withAdminMutation(async () =>
  ok({ error: "READ_ONLY", message: "Analytics is read-only; use GET." }, 400),
);
