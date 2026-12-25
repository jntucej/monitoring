// src/app/api/admin/shifts/route.ts
// POST   /api/admin/shifts        — add a recurring duty pattern
// PATCH  /api/admin/shifts        — edit / enable-disable a shift
// DELETE /api/admin/shifts?id=    — remove a shift
//
// Writes to public.shifts (schema 20271225000003_shifts.sql).
// Admin/sysadmin + warden-tier only. Null-tolerant (missing table → 500-free).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { randomUUID } from "crypto";

function requireShiftsAuth(auth: AuthContext) {
  if (!["admin", "sysadmin"].includes(auth.role)) {
    return fail("FORBIDDEN", "Requires admin/sysadmin.", 403);
  }
  return null;
}

async function safeInsert(sql: string, params: unknown[]): Promise<{ id?: string; error?: string }> {
  try {
    const { rows } = await query<{ id?: string }>(sql, params as never[]);
    return { id: rows[0]?.id };
  } catch (err) {
    const code = (err as { code?: string })?.code;
    // 42P01 = missing table (shifts not migrated yet) → friendly, not a crash.
    if (code === "42P01") return { error: "shifts table not available (run the migration)" };
    throw err;
  }
}

export const GET = withApiChain(async (_req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
  const denied = requireShiftsAuth(ctx.auth);
  if (denied) return denied;
  try {
    const { rows } = await query(
      `SELECT s.id, s.user_id, u.name AS user_name, u.unique_id AS user_unique_id,
              s.location_id, g.location_code, g.name AS location_name,
              s.role_label, s.weekday, s.start_time, s.end_time, s.notes,
              s.enabled, s.created_at, s.updated_at
         FROM shifts s
         LEFT JOIN users u ON u.id = s.user_id
         LEFT JOIN locations g ON g.id = s.location_id
        ORDER BY s.weekday, s.start_time, u.name
        LIMIT 500`,
    );
    return ok(rows);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "42P01") return fail("UNAVAILABLE", "shifts table not available (run the migration)", 503);
    console.error("shifts GET:", err);
    return fail("INTERNAL_ERROR", "Failed to list shifts.", 500);
  }
}, { route: "/api/admin/shifts", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { windowMs: 60_000, maxRequests: 60 } });

export const POST = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
  const denied = requireShiftsAuth(ctx.auth);
  if (denied) return denied;
  const b = (await req.json().catch(() => ({}))) as {
    user_id?: string; location_id?: string; weekday?: number; start_time?: string; end_time?: string; role_label?: string;
  };
  if (!b.user_id || b.weekday == null || !b.start_time || !b.end_time) {
    return fail("VALIDATION_ERROR", "user_id, weekday, start_time, end_time are required.", 400);
  }
  const id = randomUUID();
  const out = await safeInsert(
    `INSERT INTO shifts (id, user_id, location_id, role_label, weekday, start_time, end_time)
     VALUES ($1, $2::uuid, $3, $4, $5, $6, $7) RETURNING id`,
    [id, b.user_id, b.location_id ?? null, b.role_label ?? null, b.weekday, b.start_time, b.end_time],
  );
  if (out.error) return fail("UNAVAILABLE", out.error, 503);
  return ok({ id, created: true }, 201);
}, { route: "/api/admin/shifts", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { windowMs: 60_000, maxRequests: 30 } });

export const PATCH = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
  const denied = requireShiftsAuth(ctx.auth);
  if (denied) return denied;
  const b = (await req.json().catch(() => ({}))) as { id?: string; enabled?: boolean; weekday?: number; start_time?: string; end_time?: string; location_id?: string };
  if (!b.id) return fail("VALIDATION_ERROR", "id is required.", 400);
  try {
    const { rowCount } = await query(
      `UPDATE shifts SET
         enabled = COALESCE($2, enabled),
         weekday = COALESCE($3, weekday),
         start_time = COALESCE($4, start_time),
         end_time = COALESCE($5, end_time),
         location_id = COALESCE($6, location_id),
         updated_at = NOW()
       WHERE id = $1::uuid`,
      [b.id, b.enabled ?? null, b.weekday ?? null, b.start_time ?? null, b.end_time ?? null, b.location_id ?? null],
    );
    if (!rowCount) return fail("NOT_FOUND", "Shift not found.", 404);
    return ok({ id: b.id, updated: true });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "42P01") return fail("UNAVAILABLE", "shifts table not available (run the migration)", 503);
    console.error("shifts PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to update shift.", 500);
  }
}, { route: "/api/admin/shifts", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { windowMs: 60_000, maxRequests: 30 } });

export const DELETE = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
  const denied = requireShiftsAuth(ctx.auth);
  if (denied) return denied;
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return fail("VALIDATION_ERROR", "id query param required.", 400);
  try {
    const { rowCount } = await query(`DELETE FROM shifts WHERE id = $1::uuid`, [id]);
    if (!rowCount) return fail("NOT_FOUND", "Shift not found.", 404);
    return ok({ id, deleted: true });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "42P01") return fail("UNAVAILABLE", "shifts table not available (run the migration)", 503);
    console.error("shifts DELETE:", err);
    return fail("INTERNAL_ERROR", "Failed to delete shift.", 500);
  }
}, { route: "/api/admin/shifts", auth: "user", requiredRole: ["admin", "sysadmin"], rateLimit: { windowMs: 60_000, maxRequests: 20 } });