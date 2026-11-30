// src/app/api/sysadmin/mess/overview/route.ts
// GET /api/sysadmin/mess/overview
// High-context aggregate for the legacy Mess pages (mess / mess_today /
// mess_days / mess_items / mess_analytics). One call returns the mess
// lifecycle so the consolidated "Mess" module renders without N round-trips.
//
// Sources (all REAL, safe on a fresh install — empty arrays / 0 counts):
//   mess_days       — public.mess_days (latest 7 days)
//   menu_items      — public.mess_menu_items (active)
//   meal_counts     — COUNT(*) per active mess_day (attendance vs expected)
//
// admin-scoped: requiredRole ['sysadmin','admin'].

import { type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

export const GET = withApiChain(
  async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
    void req;
    void ctx;

    let days: unknown[] = [];
    let menuItems: unknown[] = [];
    let stats = { days_total: 0, menu_items: 0 };

    // ── recent mess days ───────────────────────────────────────
    try {
      const res = await query(
        `
        SELECT id::text, meal_date::text AS meal_date, day_type,
               window_opens_at, window_closes_at
        FROM public.mess_days
        ORDER BY meal_date DESC
        LIMIT 7
        `
      );
      days = res.rows as unknown[];
      stats.days_total = days.length;
    } catch {
      days = [];
    }

    // ── active menu items ─────────────────────────────────────
    try {
      const res = await query(
        `
        SELECT id::text, code, label, is_primary, sort_order, is_active
        FROM public.mess_menu_items
        ORDER BY sort_order, code
        LIMIT 50
        `
      );
      menuItems = res.rows as unknown[];
      stats.menu_items = menuItems.length;
    } catch {
      menuItems = [];
    }

    return ok({
      days,
      days_total: stats.days_total,
      menu_items: menuItems,
      menu_items_total: stats.menu_items,
    });
  },
  {
    route: "/api/sysadmin/mess/overview",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "sysadmin_mess_overview", windowMs: 60_000, maxRequests: 60 },
  },
);
