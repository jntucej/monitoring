// src/app/api/admin/holidays/bulk/commit/route.ts
// POST /api/admin/holidays/bulk/commit
// Commit validated holiday rows into schedule_exceptions (override_mode='holiday').
// Existing (target_type,target_id,date) rows are updated (reason replaced).
// CSV columns: date,name,scope,target
import { NextRequest, NextResponse } from "next/server";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

interface HolidayRow {
  date: string;
  name: string;
  scope: string;
  target: string;
}

function parseCsv(csv: string): string[][] {
  return csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(",").map((c) => c.trim()));
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  try {
    const body = await req.json().catch(() => ({}));
    const csv = body.csv || body.csvText || body.content || "";
    const skipErrors = body.skipErrors !== false;
    if (!csv) {
      return NextResponse.json({ success: false, error: { message: "No CSV content supplied" } }, { status: 400 });
    }

    const lines = parseCsv(csv);
    const first = (lines[0] ?? []).map((c) => c.toLowerCase());
    const hasHeader = first.includes("date") || first.includes("name");
    const dataRows = hasHeader ? lines.slice(1) : lines;

    const rows: HolidayRow[] = [];
    const errors: Array<{ row: number; message: string }> = [];
    dataRows.forEach((cols, i) => {
      const [date, name, scopeRaw, target] = cols;
      const scope = (scopeRaw || "campus").toLowerCase();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return errors.push({ row: i + 1, message: "date must be YYYY-MM-DD" });
      if (!name) return errors.push({ row: i + 1, message: "name is required" });
      if (!["campus", "gate", "class"].includes(scope)) return errors.push({ row: i + 1, message: "scope must be campus|gate|class" });
      if (scope !== "campus" && !target) return errors.push({ row: i + 1, message: `target required for ${scope} scope` });
      rows.push({ date, name, scope, target: scope === "campus" ? "all" : target });
    });

    if (errors.length > 0 && !skipErrors) {
      return NextResponse.json({ success: false, error: { message: "Validation errors present", details: errors } }, { status: 400 });
    }

    let inserted = 0;
    for (const r of rows) {
      const { rowCount } = await query(
        `INSERT INTO public.schedule_exceptions
           (target_type, target_id, exception_date, override_mode, reason, created_by)
         VALUES ($1, $2, $3::date, 'holiday', $4, $5::uuid)
         ON CONFLICT (target_type, target_id, exception_date) DO UPDATE
           SET reason = EXCLUDED.reason
         RETURNING id`,
        [r.scope, r.target, r.date, r.name, ctx.auth.userId],
        { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role },
      );
      if (rowCount) inserted++;
    }

    await addAudit({
      action: "HOLIDAY_BULK_IMPORT",
      userId: ctx.auth.userId,
      role: ctx.auth.role as any,
      details: { inserted, total: rows.length },
      userName: ctx.auth.email,
    });

    return NextResponse.json({ success: true, data: { inserted, skipped: 0, total: rows.length, errors } });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Commit failed" } },
      { status: 500 },
    );
  }
}

export const POST = withAdminMutation(handlePost);