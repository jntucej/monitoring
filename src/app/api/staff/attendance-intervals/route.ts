// src/app/api/staff/attendance-intervals/route.ts
//
// Phase C — Interval-based staff attendance over movement_logs.
//
// Attendance/presence is a DERIVED result computed over movement intervals
// (paired IN→OUT). Every IN/OUT is preserved independently — NEVER first-IN/
// last-OUT shortcuts. See src/lib/attendance-intervals.ts.
//
// Server-side authorization on every sensitive action. Returns per-person
// daily intervals + aggregates for a date range.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import {
  computePersonAttendance,
  fetchMovementRowsForRange,
  auditAttendanceRead,
} from "@/lib/attendance-intervals";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { z } from "zod";

export const dynamic = "force-dynamic";

const QuerySchema = z.object({
  user_id: z.string().uuid().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const { searchParams } = new URL(req.url);
  const parsed = QuerySchema.safeParse({
    user_id: searchParams.get("user_id") || undefined,
    from: searchParams.get("from") || undefined,
    to: searchParams.get("to") || undefined,
  });
  if (!parsed.success) {
    return fail("INVALID_QUERY", "from/to must be YYYY-MM-DD; user_id must be UUID", 400);
  }

  const from = parsed.data.from || new Date().toISOString().slice(0, 10);
  const to = parsed.data.to || from;
  const targetUserId = parsed.data.user_id;

  // Authorization: staff view their own; admins/hod/sysadmin/faculty can view others.
  const isSelf = targetUserId ? targetUserId === auth.userId : true;
  if (targetUserId && targetUserId !== auth.userId) {
    if (!["admin", "sysadmin", "hod", "faculty", "principal", "supervisor"].includes(auth.role)) {
      return fail("FORBIDDEN", "Insufficient role to view another person's attendance", 403);
    }
  }

  // Build the date range (inclusive).
  const dates: string[] = [];
  let d = new Date(from);
  const end = new Date(to);
  while (d <= end) {
    dates.push(d.toISOString().slice(0, 10));
    d = new Date(d.getTime() + 24 * 60 * 60 * 1000);
  }

  // Resolve which users to load.
  let userIds: string[] = [auth.userId];
  if (targetUserId) userIds = [targetUserId];

  // Fetch raw movement rows for the range (DB-backed).
  const movements = await fetchMovementRowsForRange(userIds, from, to);

  // Enrich user info (name, employee_id, department, designation).
  type UserRow = {
    id: string;
    name: string | null;
    email: string | null;
    role: string | null;
    department_id: string | null;
    employee_details: Array<{ employee_id: string | null; designation: string | null; department_id: string | null }> | null;
  };
  const placeholders = userIds.map((_, i) => `$${i + 1}`).join(",");
  const { rows: userRows } = await query<UserRow>(
    `SELECT u.id, u.name, u.email, u.role, u.department_id,
            ed.employee_id, ed.designation, ed.department_id AS emp_department_id
       FROM public.users u
       LEFT JOIN public.employee_details ed ON ed.user_id = u.id
      WHERE u.id = ANY($1::uuid[])`,
    [userIds],
  );

  const byUser = new Map<string, UserRow>();
  for (const u of userRows) byUser.set(u.id, u);

  const persons = userIds.map((uid) => {
    const u = byUser.get(uid);
    const personMovements = movements.filter((m) => m.user_id === uid);
    return computePersonAttendance(
      uid,
      u?.name ?? null,
      u?.employee_details?.[0]?.employee_id ?? null,
      u?.employee_details?.[0]?.emp_department_id ?? u?.department_id ?? null,
      u?.employee_details?.[0]?.designation ?? null,
      dates,
      personMovements,
    );
  });

  await auditAttendanceRead(auth.userId, targetUserId || auth.userId, from, to);

  return ok({
    from,
    to,
    dates,
    persons,
    summary: {
      totalPersons: persons.length,
      totalPresentDays: persons.reduce((s, p) => s + p.presentDays, 0),
      totalAbsentDays: persons.reduce((s, p) => s + p.absentDays, 0),
      totalPartialDays: persons.reduce((s, p) => s + p.partialDays, 0),
      totalMinutes: persons.reduce((s, p) => s + p.totalMinutes, 0),
    },
  });
}

export const GET = withApiChain(handleGet, {
  route: "/api/staff/attendance-intervals",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "faculty", "staff", "principal", "supervisor"],
  rateLimit: { keyPrefix: "staff_attendance_intervals", maxRequests: 60 },
});
