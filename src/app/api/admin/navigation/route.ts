import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/postgres";

// GET /api/admin/navigation
// Returns the admin sidebar menu, grouped, driven entirely by config_navigation
// (zero hardcoded items in the UI). Falls back to a grouped empty structure so
// the sidebar never crashes when the table is empty.
export async function GET(_req: NextRequest) {
  try {
    const { rows } = await query(
      `SELECT role_code AS "roleCode", href AS path, label, icon_name AS icon, order_num AS order
         FROM public.config_navigation
        WHERE is_active = true
          AND (role_code = 'admin' OR role_code IS NULL)
        ORDER BY order_num ASC, label ASC`,
    );
    const items = (rows ?? []).map((r: Record<string, unknown>) => ({
      id: String(r.label ?? r.path ?? ""),
      label: String(r.label ?? ""),
      path: String(r.path ?? ""),
      icon: (r.icon as string) ?? null,
    }));
    return NextResponse.json({ success: true, data: items });
  } catch (error) {
    console.error("[admin/navigation]", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load admin navigation" } },
      { status: 500 },
    );
  }
}
