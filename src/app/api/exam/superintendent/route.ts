import { NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { RATE_LIMITS } from "@/config/app-constants";
import { TIER } from "@/server/policy/roles";

/**
 * GET /api/exam/superintendent
 *
 * Live KPIs for the superintendent dashboard: today's exam-day access
 * state, open exceptions, and pending exam workflow items. All reads hit
 * real tables, guarded with to_regclass so a fresh install without the
 * exam tables returns a documented empty structure instead of a SQL error.
 */
export const GET = withApiChain(async (): Promise<Response> => {
  const now = new Date().toISOString().slice(0, 10);

  async function tableExists(name: string): Promise<boolean> {
    try {
      const { rows } = await query<{ exists: boolean }>(
        `SELECT to_regclass($1) IS NOT NULL AS exists`,
        [`public.${name}`],
      );
      return Boolean(rows[0]?.exists);
    } catch {
      return false;
    }
  }

  const [hasDayState, hasExceptions, hasPermReqs] = await Promise.all([
    tableExists("exam_day_state"),
    tableExists("exam_access_exceptions"),
    tableExists("permission_requests"),
  ]);

  let access_state: string | null = null;
  if (hasDayState) {
    const { rows } = await query<{ access_state: string }>(
      `SELECT access_state FROM exam_day_state WHERE day = $1::date`,
      [now],
    );
    access_state = rows[0]?.access_state ?? null;
  }

  let open_exceptions = 0;
  if (hasExceptions) {
    const { rows } = await query<{ n: string | number }>(
      `SELECT COUNT(*)::text AS n FROM exam_access_exceptions
        WHERE day = $1::date AND resolved = false`,
      [now],
    );
    open_exceptions = Number(rows[0]?.n ?? 0);
  }

  let pending_exam_items = 0;
  if (hasPermReqs) {
    const { rows } = await query<{ n: string | number }>(
      `SELECT COUNT(*)::text AS n FROM permission_requests
        WHERE workflow_type = 'exam' AND status = 'PENDING'`,
      [],
    );
    pending_exam_items = Number(rows[0]?.n ?? 0);
  }

  const items = [
    { id: "access_state", label: "Gate state", value: access_state ?? "unknown", tone: access_state === "open" ? "ok" : "warn" },
    { id: "open_exceptions", label: "Open exceptions", value: open_exceptions, tone: open_exceptions > 0 ? "warn" : "ok" },
    { id: "pending_exam_items", label: "Pending clearance items", value: pending_exam_items, tone: pending_exam_items > 0 ? "warn" : "ok" },
  ];

  return NextResponse.json({
    success: true,
    data: {
      items,
      total: items.length,
      asOf: new Date().toISOString(),
    },
  });
}, {
  route: "/api/exam/superintendent",
  auth: "user",
  requiredRole: TIER.APPROVER,
  rateLimit: { ...RATE_LIMITS.read, keyPrefix: "exam_superintendent_get" },
});
