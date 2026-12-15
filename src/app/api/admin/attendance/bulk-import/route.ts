// src/app/api/admin/attendance/bulk-import/route.ts
//
// Admin bulk-import attendance records endpoint.
// POST /api/admin/attendance/bulk-import
//   Body: { records: [{ studentId, roll, status, date?, time_in?, time_out? }] }
//   - Creates/updates attendance_records for the given students
//   - Status: "present_online" | "present_offline" | "present_counted" | "absent"
//   - Auto-generates date= CURRENT_DATE if not provided
//   - Deduplication via dedupe_key = studentId + date
//
// GET — returns import schema/docs (no DB read needed).
import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withAdminMutation } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };
type ImportRecord = {
  studentId: string;
  roll: string;
  status: "present_online" | "present_offline" | "present_counted" | "absent";
  date?: string; // YYYY-MM-DD, defaults to CURRENT_DATE
  time_in?: string;
  time_out?: string;
};

async function implGet(_req: NextRequest, ctx: Ctx) {
  return NextResponse.json({
    success: true,
    data: {
      route: "/api/admin/attendance/bulk-import",
      method: "POST",
      description: "Bulk-import attendance records for multiple students at once.",
      body: {
        records: {
          studentId: "UUID string",
          roll: "Student roll number (unique identifier)",
          status: "'present_online' | 'present_offline' | 'present_counted' | 'absent'",
          date: "Optional YYYY-MM-DD (defaults to today)",
          time_in: "Optional HH:MM format",
          time_out: "Optional HH:MM format",
        },
      },
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
    },
  });
}

async function implPost(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const body = await req.json().catch(() => ({}));
  const { records = [] } = body as { records: ImportRecord[] };

  if (records.length === 0) {
    return NextResponse.json(
      { success: false, error: "No records provided" },
      { status: 400 }
    );
  }

  // Validate status values
  const validStatuses = ["present_online", "present_offline", "present_counted", "absent"];
  for (const rec of records) {
    if (!validStatuses.includes(rec.status)) {
      return NextResponse.json(
        { success: false, error: `Invalid status: ${rec.status}` },
        { status: 400 }
      );
    }
  }

  // Build the INSERT ... ON CONFLICT upsert query
  const values: unknown[] = [];
  const sets: string[] = [];

  records.forEach((rec, i) => {
    const base = i * 5;
    const date = rec.date || new Date().toISOString().slice(0, 10);
    const dedupeKey = `${rec.studentId}-${date}`;

    values.push(
      rec.studentId,
      date,
      rec.status,
      dedupeKey,
      JSON.stringify({
        source: "admin_bulk_import",
        sessionId: null,
        classId: null,
        timeIn: rec.time_in,
        timeOut: rec.time_out,
      })
    );

    sets.push(`($${base + 1}::uuid, $${base + 2}::date, $${base + 3}, $${base + 4}, $${base + 5}::jsonb)`);
  });

  const { rowCount } = await query(
    `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, meta)
     VALUES ${sets.join(", ")}
     ON CONFLICT (dedupe_key) DO UPDATE
       SET status = EXCLUDED.status,
           meta = EXCLUDED.meta,
           updated_at = NOW()`,
    values
  );

  return NextResponse.json({
    success: true,
    data: {
      imported: records.length,
      inserted: rowCount,
      status: "created",
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      timestamp: new Date().toISOString(),
    },
  });
}

// Reads require admin/sysadmin session; writes go through the admin
// mutation guard (authN + role + rate limit + trusted headers).
export const GET = withAuthorization(implGet, { requiredRole: TIER.ADMIN });
export const POST = withAdminMutation(implPost);
