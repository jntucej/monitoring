import { NextRequest, NextResponse } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { query, addAudit } from "@/lib/db";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/mess/menu/today — upsert today's menu items by meal type.
 *
 * Body:
 *   { mealDate?: string (ISO, defaults to today), mealType: BREAKFAST|LUNCH|DINNER,
 *     items: Array<{ menuItemId?: string, code?: string, label?: string,
 *                    isAvailable?: boolean }> }
 *
 * For each item:
 *   - if menuItemId given: ensure mess_day_items row exists for that day+meal,
 *     update is_available
 *   - if code+label given (no id): find-or-create a mess_menu_items catalog
 *     entry by code, then upsert the day item
 *
 * Upserts via ON CONFLICT (mess_day_id, menu_item_id) DO UPDATE.
 * Requires mess_staff/admin/hostel_manager.
 */
async function implPost(
  req: NextRequest,
  ctx: ApiChainContext<unknown, AuthContext>,
) {
  const { auth } = ctx;
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return fail("BAD_BODY", "Invalid JSON body", 400);
    }
    const mealType = String(body.mealType ?? "").toUpperCase();
    if (!["BREAKFAST", "LUNCH", "DINNER"].includes(mealType)) {
      return fail("BAD_MEAL_TYPE", "mealType must be BREAKFAST, LUNCH, or DINNER", 400);
    }
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return fail("NO_ITEMS", "items must be a non-empty array", 400);
    }

    // Resolve the day (create if missing).
    const mealDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.mealDate ?? ""))
      ? String(body.mealDate)
      : new Date().toISOString().slice(0, 10);

    const dayRes = await query<{ id: string }>(
      `INSERT INTO mess_days (meal_date, meal_type, is_active)
       VALUES ($1, $2, TRUE)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [mealDate, mealType],
    );
    // ON CONFLICT DO NOTHING returns no row if it existed; select it then.
    let dayId = dayRes.rows[0]?.id;
    if (!dayId) {
      const sel = await query<{ id: string }>(
        `SELECT id FROM mess_days WHERE meal_date = $1 AND meal_type = $2 LIMIT 1`,
        [mealDate, mealType],
      );
      dayId = sel.rows[0]?.id;
    }
    if (!dayId) {
      return fail("DAY_RESOLVE_FAILED", "Could not resolve/create mess day", 500);
    }

    const upserted: Array<{ id: string; code: string; isAvailable: boolean }> = [];
    for (const raw of items) {
      if (typeof raw !== "object" || raw === null) continue;
      const isAvailable = raw.isAvailable === false ? false : true;

      let menuItemId: string | null = raw.menuItemId
        ? String(raw.menuItemId)
        : null;

      if (!menuItemId) {
        // Find or create catalog item by code.
        const code = String(raw.code ?? "").trim().toUpperCase();
        const label = String(raw.label ?? "").trim();
        if (!code) {
          continue; // skip blank items
        }
        const catalogRes = await query<{ id: string }>(
          `INSERT INTO mess_menu_items (code, label)
           VALUES ($1, $2)
           ON CONFLICT (code) DO UPDATE SET label = EXCLUDED.label
           RETURNING id`,
          [code, label || code],
        );
        menuItemId = catalogRes.rows[0]?.id ?? null;
        if (!menuItemId) continue;
      }

      const up = await query<{ id: string; code: string; is_available: boolean }>(
        `INSERT INTO mess_day_items (mess_day_id, menu_item_id, is_available)
         VALUES ($1::uuid, $2::uuid, $3)
         ON CONFLICT (mess_day_id, menu_item_id)
         DO UPDATE SET is_available = EXCLUDED.is_available
         RETURNING id::text AS id, (SELECT mi.code FROM mess_menu_items mi WHERE mi.id = mess_day_items.menu_item_id) AS code, is_available`,
        [dayId, menuItemId, isAvailable],
      );
      const row = up.rows[0];
      if (row) upserted.push({ id: row.id, code: row.code, isAvailable: row.is_available });
    }

    // Audit log for the menu change.
    await addAudit({
      action: "MESS_MENU_TODAY_UPDATE",
      userId: auth.userId,
      details: { mealDate, mealType, count: upserted.length },
    }).catch(() => undefined);

    return ok({ mealDate, mealType, items: upserted, count: upserted.length });
  } catch (err) {
    console.error("[mess/menu/today POST]", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to update today's menu" } },
      { status: 500 },
    );
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/mess/menu/today",
  auth: "user",
  requiredRole: ["mess_incharge", "admin", "sysadmin", "hostel_manager"],
  rateLimit: { keyPrefix: "mess_menu_today", maxRequests: 30 },
});
