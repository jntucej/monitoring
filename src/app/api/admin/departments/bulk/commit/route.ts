// src/app/api/admin/departments/bulk/commit/route.ts
// POST /api/admin/departments/bulk/commit
// Commit validated department rows. Existing codes are skipped (never
// overwritten) unless skipErrors is false, in which case the whole batch
// fails on the first collision.
import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withTransaction } from "@/lib/db";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

interface DeptRow {
  code: string;
  name: string;
  hodEmail: string;
}

function parseCsv(csv: string): string[][] {
  return csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(",").map((c) => c.trim()));
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = await req.json().catch(() => ({}));
    const csv = body.csv || body.csvText || body.content || "";
    const skipErrors = body.skipErrors !== false;
    if (!csv) {
      return NextResponse.json({ success: false, error: { message: "No CSV content supplied" } }, { status: 400 });
    }

    const lines = parseCsv(csv);
    const first = (lines[0] ?? []).map((c) => c.toLowerCase());
    const hasHeader = first.includes("code") || first.includes("name");
    const dataRows = hasHeader ? lines.slice(1) : lines;

    const rows: DeptRow[] = [];
    const errors: Array<{ row: number; message: string }> = [];
    dataRows.forEach((cols, i) => {
      const [code, name, hodEmail] = cols;
      if (!code || !name) errors.push({ row: i + 1, message: "code and name are required" });
      else rows.push({ code, name, hodEmail: hodEmail ?? "" });
    });

    if (errors.length > 0 && !skipErrors) {
      return NextResponse.json({ success: false, error: { message: "Validation errors present", details: errors } }, { status: 400 });
    }

    let inserted = 0;
    let skipped = 0;
    await withTransaction(
      async (client) => {
        for (const r of rows) {
          const { rowCount } = await client.query(
            `INSERT INTO public.departments (code, name)
             SELECT $1, $2
             WHERE NOT EXISTS (SELECT 1 FROM public.departments WHERE code = $1)`,
            [r.code, r.name]
          );
          if (rowCount && rowCount > 0) inserted++;
          else skipped++;
        }
      },
      { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role }
    );

    await addAudit({
      action: "DEPARTMENT_BULK_IMPORT",
      userId: ctx.auth.userId,
      role: ctx.auth.role as any,
      details: { inserted, skipped, total: rows.length },
      userName: ctx.auth.email,
    });

    return NextResponse.json({ success: true, data: { inserted, skipped, total: rows.length, errors } });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Commit failed" } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["admin", "sysadmin"] });