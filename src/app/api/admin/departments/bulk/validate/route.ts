// src/app/api/admin/departments/bulk/validate/route.ts
// POST /api/admin/departments/bulk/validate
// Dry-run validation of a department CSV. No writes.
// CSV columns: code,name,hodEmail
import { NextRequest, NextResponse } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { getSupabaseServiceClient } from "@/lib/dbClient";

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

async function handlePost(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const csv = body.csv || body.csvText || body.content || "";
    if (!csv) {
      return NextResponse.json({ success: false, error: { message: "No CSV content supplied" } }, { status: 400 });
    }

    const lines = parseCsv(csv);
    if (lines.length === 0) {
      return NextResponse.json({ success: false, error: { message: "Empty CSV" } }, { status: 400 });
    }

    // Skip header if first row looks like headers
    const first = lines[0].map((c) => c.toLowerCase());
    const hasHeader = first.includes("code") || first.includes("name");
    const dataRows = hasHeader ? lines.slice(1) : lines;

    const errors: Array<{ row: number; message: string }> = [];
    const validRows: DeptRow[] = [];

    dataRows.forEach((cols, i) => {
      const [code, name, hodEmail] = cols;
      if (!code || !name) {
        errors.push({ row: i + 1, message: "code and name are required" });
      } else {
        validRows.push({ code, name, hodEmail: hodEmail ?? "" });
      }
    });

    // Classify existing codes as skipped
    const svc = getSupabaseServiceClient();
    const codes = validRows.map((r) => r.code);
    const existing = new Set<string>();
    if (codes.length > 0) {
      const { data } = await svc.from("departments").select("code").in("code", codes);
      for (const row of data ?? []) if (row?.code) existing.add(String(row.code));
    }
    const skippedRows: Array<{ row: number; code: string; name: string }> = [];
    const kept: DeptRow[] = [];
    validRows.forEach((r, i) => {
      if (existing.has(r.code)) skippedRows.push({ row: i + 1, code: r.code, name: r.name });
      else kept.push(r);
    });

    return NextResponse.json({
      success: true,
      data: {
        validRows: kept,
        errors,
        skippedRows,
        summary: { valid: kept.length, invalid: errors.length, skipped: skippedRows.length, total: dataRows.length },
      },
    });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: { message: error instanceof Error ? error.message : "Validation failed" } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handlePost, { requiredRole: ["admin", "sysadmin"] });