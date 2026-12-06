// src/app/api/admin/holidays/bulk/validate/route.ts
// POST /api/admin/holidays/bulk/validate
// Dry-run validation of a holiday CSV. No writes.
// CSV columns: date,name,scope,target
//   scope  = campus | gate | class   (default campus)
//   target = target id (gate/class id; ignored for campus)
import { NextRequest, NextResponse } from "next/server";
import { withAdminMutation } from "@/server/http/mutation-guard";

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

function classify(csv: string) {
  const lines = parseCsv(csv);
  const first = (lines[0] ?? []).map((c) => c.toLowerCase());
  const hasHeader = first.includes("date") || first.includes("name");
  const dataRows = hasHeader ? lines.slice(1) : lines;

  const errors: Array<{ row: number; message: string }> = [];
  const validRows: HolidayRow[] = [];

  dataRows.forEach((cols, i) => {
    const [date, name, scopeRaw, target] = cols;
    const scope = (scopeRaw || "campus").toLowerCase();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) {
      errors.push({ row: i + 1, message: "date must be YYYY-MM-DD" });
      return;
    }
    if (!name) {
      errors.push({ row: i + 1, message: "name is required" });
      return;
    }
    if (!["campus", "gate", "class"].includes(scope)) {
      errors.push({ row: i + 1, message: "scope must be campus|gate|class" });
      return;
    }
    if (scope !== "campus" && !target) {
      errors.push({ row: i + 1, message: `target required for ${scope} scope` });
      return;
    }
    validRows.push({ date, name, scope, target: scope === "campus" ? "all" : target });
  });

  return { validRows, errors, total: dataRows.length };
}

async function handlePost(req: NextRequest): Promise<Response> {
  try {
    const body = await req.json().catch(() => ({}));
    const csv = body.csv || body.csvText || body.content || "";
    if (!csv) {
      return NextResponse.json({ success: false, error: { message: "No CSV content supplied" } }, { status: 400 });
    }
    const { validRows, errors, total } = classify(csv);
    return NextResponse.json({
      success: true,
      data: {
        validRows,
        errors,
        skippedRows: [],
        summary: { valid: validRows.length, invalid: errors.length, skipped: 0, total },
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Validation failed" } },
      { status: 500 },
    );
  }
}

export const POST = withAdminMutation(handlePost);