// src/app/api/admin/holidays/route.ts
// Canonical holiday store = public.schedule_exceptions rows with
// override_mode = 'holiday'. One row per (target_type, target_id, date).
//
// GET    /api/admin/holidays               — list holidays (optionally ?from=&to=&scope=)
// POST   /api/admin/holidays               — create a holiday
// DELETE /api/admin/holidays?id=<uuid>     — remove a holiday
//
// target_type: 'campus' (target_id 'all') | 'gate' (gate id) | 'class' (class id)
// Admin/sysadmin only.
import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

interface HolidayRow {
  id: string;
  target_type: string;
  target_id: string;
  exception_date: string;
  override_mode: string;
  reason: string;
  created_at: string;
}

const VALID_TARGETS = new Set(["campus", "gate", "class"]);

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> {
  try {
    const from = req.nextUrl.searchParams.get("from");
    const to = req.nextUrl.searchParams.get("to");
    const scope = req.nextUrl.searchParams.get("scope"); // campus | gate | class

    const params: unknown[] = [];
    const where: string[] = [`override_mode = 'holiday'`];
    if (scope && VALID_TARGETS.has(scope)) {
      params.push(scope);
      where.push(`target_type = $${params.length}`);
    }
    if (from) {
      params.push(from);
      where.push(`exception_date >= $${params.length}::date`);
    }
    if (to) {
      params.push(to);
      where.push(`exception_date <= $${params.length}::date`);
    }

    const { rows } = await query<HolidayRow>(
      `SELECT id, target_type, target_id, exception_date, override_mode, reason, created_at
         FROM public.schedule_exceptions
        WHERE ${where.join(" AND ")}
        ORDER BY exception_date ASC, target_type ASC`,
      params,
    );

    // Attach gate / class labels where resolvable (best-effort, non-fatal).
    const holidays = rows ?? [];
    return NextResponse.json({ success: true, data: { holidays, count: holidays.length } });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Failed to list holidays" } },
      { status: 500 },
    );
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  try {
    const b = await req.json().catch(() => ({}));
    const targetType = String(b?.target_type ?? b?.scope ?? "campus").trim();
    const targetId = String(b?.target_id ?? (targetType === "campus" ? "all" : "")).trim();
    const date = String(b?.exception_date ?? b?.date ?? "").trim();
    const name = String(b?.reason ?? b?.name ?? "").trim();

    if (!VALID_TARGETS.has(targetType)) {
      return NextResponse.json({ success: false, error: { message: "target_type must be campus|gate|class" } }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ success: false, error: { message: "date must be YYYY-MM-DD" } }, { status: 400 });
    }
    if (!name) {
      return NextResponse.json({ success: false, error: { message: "name (reason) is required" } }, { status: 400 });
    }
    if (targetType !== "campus" && !targetId) {
      return NextResponse.json({ success: false, error: { message: `target_id required for ${targetType} scope` } }, { status: 400 });
    }

    const { rows } = await query<HolidayRow>(
      `INSERT INTO public.schedule_exceptions
         (target_type, target_id, exception_date, override_mode, reason, created_by)
       VALUES ($1, $2, $3::date, 'holiday', $4, $5::uuid)
       ON CONFLICT (target_type, target_id, exception_date) DO UPDATE
         SET reason = EXCLUDED.reason
       RETURNING id, target_type, target_id, exception_date, override_mode, reason, created_at`,
      [targetType, targetId || "all", date, name, ctx.auth.userId],
      { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role },
    );

    await addAudit({
      action: "HOLIDAY_CREATED",
      userId: ctx.auth.userId,
      role: ctx.auth.role as any,
      details: { targetType, targetId, date, name },
      userName: ctx.auth.email,
    });

    return NextResponse.json({ success: true, data: rows[0] });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Failed to create holiday" } },
      { status: 500 },
    );
  }
}

async function handleDelete(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) {
      return NextResponse.json({ success: false, error: { message: "id query param required" } }, { status: 400 });
    }
    const { rowCount } = await query(
      `DELETE FROM public.schedule_exceptions WHERE id = $1::uuid AND override_mode = 'holiday'`,
      [id],
      { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role },
    );
    if (!rowCount) {
      return NextResponse.json({ success: false, error: { message: "Holiday not found" } }, { status: 404 });
    }
    await addAudit({
      action: "HOLIDAY_DELETED",
      userId: ctx.auth.userId,
      role: ctx.auth.role as any,
      details: { id },
      userName: ctx.auth.email,
    });
    return NextResponse.json({ success: true, data: { id, deleted: true } });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Failed to delete holiday" } },
      { status: 500 },
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/holidays",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin_holidays", maxRequests: 60 },
});
export const POST = withAdminMutation(handlePost);
export const DELETE = withAdminMutation(handleDelete);