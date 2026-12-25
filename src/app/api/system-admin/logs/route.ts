// src/app/api/system-admin/logs/route.ts
// Centralized audit logs from the real `audit_logs` table.
// Never fabricates log entries: reports the table as unavailable when missing.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

function escapeCsv(value: any): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function pgSafe<T extends QueryResultRow = any>(sql: string, params: any[] = []) {
  try {
    const result = await query<T>(sql, params);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "100", 10), 1000);
  const offset = Math.max(parseInt(searchParams.get("offset") ?? "0", 10), 0);
  const action = searchParams.get("action") ?? undefined;
  const userId = searchParams.get("userId") ?? undefined;
  const severity = searchParams.get("severity") ?? undefined;
  const format = searchParams.get("format") ?? undefined;

  const tableExists = await pgSafe<{ exists: string }>(
    `SELECT to_regclass('public.audit_logs') AS exists`
  );

  let logs: Array<{
    id: string | null;
    action: string;
    userId: string | null;
    userName: string;
    userRole: string;
    details: Record<string, any> | null;
    ipAddress: string | null;
    userAgent: string | null;
    timestamp: string | null;
  }> = [];

  let available = false;
  let source: "postgres" | "unavailable" = "unavailable";
  let error: string | undefined;
  let count = 0;

  if (tableExists.ok && tableExists.rows[0]?.exists) {
    available = true;
    source = "postgres";

    const conditions: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    if (action) {
      conditions.push(`action = $${paramIdx++}`);
      params.push(action);
    }
    if (userId) {
      conditions.push(`user_id = $${paramIdx++}`);
      params.push(userId);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const countRes = await pgSafe<{ total: string }>(
      `SELECT count(*)::text AS total FROM public.audit_logs ${where}`,
      params
    );
    if (countRes.ok) count = Number(countRes.rows[0]?.total ?? 0);

    const rowsRes = await pgSafe<{
      id: string | null;
      action: string;
      user_id: string | null;
      user_name: string;
      user_role: string;
      details: Record<string, any> | null;
      ip_address: string | null;
      user_agent: string | null;
      timestamp: string | null;
    }>(
      `SELECT id, action, user_id, user_name, user_role, details,
              ip_address, user_agent, timestamp
       FROM public.audit_logs ${where}
       ORDER BY timestamp DESC NULLS LAST
       LIMIT $${paramIdx++} OFFSET $${paramIdx++}`,
      [...params, limit, offset]
    );
    if (rowsRes.ok) {
      logs = rowsRes.rows.map((r) => ({
        id: r.id,
        action: r.action,
        userId: r.user_id,
        userName: r.user_name,
        userRole: r.user_role,
        details: r.details ?? null,
        ipAddress: r.ip_address,
        userAgent: r.user_agent,
        timestamp: r.timestamp ?? null,
      }));
    } else {
      error = rowsRes.error;
    }
  } else {
    error = tableExists.error ?? "audit_logs table not found";
  }

  if (format === "csv") {
    const headers = ["id","action","userId","userName","userRole","details","ipAddress","userAgent","timestamp"];
    const rows = logs.map((l) => [
      escapeCsv(l.id), escapeCsv(l.action), escapeCsv(l.userId), escapeCsv(l.userName),
      escapeCsv(l.userRole), escapeCsv(l.details ? JSON.stringify(l.details) : ""),
      escapeCsv(l.ipAddress), escapeCsv(l.userAgent), escapeCsv(l.timestamp),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audit_logs_${new Date().toISOString().slice(0,10)}.csv"`,
      },
    });
  }

  return NextResponse.json({
    schema: "system-admin.logs.v1",
    generatedAt: new Date().toISOString(),
    available,
    source,
    error,
    count,
    limit,
    offset,
    logs,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };
