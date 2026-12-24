/**
 * src/app/api/staff/my-day/route.ts
 * GET /api/staff/my-day — returns the authenticated staff member's unified
 * today view (attendance status, assigned tasks, pending requests, upcoming
 * announcements). This is the single entry point for the My Day module.
 *
 * Real backend integration: reads from movement_logs, staff_tasks,
 * staff_requests, announcements, attendance_disputes, shifts.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { z } from "zod";

const MyDayQuery = z.object({
  date: z
    .string()
    .refine(
      (d) => /^\d{4}-\d{2}-\d{2}$/.test(d),
      { message: "Date must be YYYY-MM-DD (Asia/Kolkata)" }
    )
    .optional(),
});

export const dynamic = "force-dynamic";

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext; body: unknown; requestId: string }) => {
  const { auth } = ctx;

  const search = Object.fromEntries(req.nextUrl.searchParams.entries());
  const q = MyDayQuery.parse({
    date: search.date ?? undefined,
  });

  const date = q.date ?? new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  }); // YYYY-MM-DD

  // ── Today's shift assignment ─────────────────────────────────────────
  const shiftRows = await query<{
    id: string;
    weekday: number;
    start_time: string;
    end_time: string;
    role_label: string | null;
    location_id: string | null;
    enabled: boolean;
  }[]>(
    `SELECT id, weekday, start_time, end_time, role_label, location_id, enabled
     FROM public.shifts
     WHERE user_id = $1 AND enabled = TRUE
       AND weekday = EXTRACT(DOW FROM ($2::date))
     ORDER BY start_time ASC
     LIMIT 1`,
    [auth.userId, date]
  );
  const assignedShift = shiftRows.rows[0] ?? null;

  // ── Today's movement events ──────────────────────────────────────────
  const movementRows = await query<{
    id: string;
    direction: string;
    event_type: string;
    location_name: string | null;
    timestamp: string;
    verification_status: string;
  }[]>(
    `SELECT id, direction, event_type, location_name, timestamp,
            verification_status
     FROM public.movement_logs
     WHERE user_id = $1
       AND timestamp >= $2::date
       AND timestamp < ($2::date + INTERVAL '1 day')
     ORDER BY timestamp ASC`,
    [auth.userId, date]
  );

  const events = movementRows.rows;
  const firstCheckIn = events.find((e) => e.direction === "IN")?.timestamp ?? null;
  const lastCheckOut = events.find((e) => e.direction === "OUT")?.timestamp ?? null;
  const lastMovement = events[events.length - 1]?.timestamp ?? null;

  // ── Attendance status ────────────────────────────────────────────────
  let attendanceStatus: string = "absent";
  if (firstCheckIn) {
    attendanceStatus = lastCheckOut ? "present" : "partial";
  }

  const shiftStart = assignedShift
    ? `${date}T${assignedShift.start_time}:00+05:30`
    : null;
  const shiftEnd = assignedShift
    ? `${date}T${assignedShift.end_time}:00+05:30`
    : null;

  // ── Tasks ────────────────────────────────────────────────────────────
  const taskRows = await query<{
    id: string;
    title: string;
    description: string | null;
    task_id: string;
    priority: string;
    status: string;
    assigned_to: string;
    assigned_by: string | null;
    workplace_id: string | null;
    workplace_name: string | null;
    shift_id: string | null;
    deadline: string | null;
    estimated_duration_minutes: number | null;
    actual_started_at: string | null;
    actual_completed_at: string | null;
    required_evidence: boolean;
    verification_required: boolean;
    completion_description: string | null;
    evidence_urls: string[];
    created_at: string;
    updated_at: string;
  }[]>(
    `SELECT id, title, description, task_id, priority, status, assigned_to,
            assigned_by, workplace_id, workplace_name, shift_id, deadline,
            estimated_duration_minutes, actual_started_at, actual_completed_at,
            required_evidence, verification_required, completion_description,
            evidence_urls, created_at, updated_at
     FROM public.staff_tasks
     WHERE assigned_to = $1
       AND (deadline IS NULL OR deadline >= $2::date)
     ORDER BY created_at DESC`,
    [auth.userId, date]
  );

  const tasks = taskRows.rows;
  const now = new Date();
  const overdueTasks = tasks.filter(
    (t) => t.status !== "completed" && t.status !== "cancelled" &&
      t.deadline && new Date(t.deadline) < now
  );

  // ── Pending requests ─────────────────────────────────────────────────
  const requestRows = await query<{
    id: string;
    ticket_number: string | null;
    request_type: string;
    reason: string;
    status: string;
    expected_departure: string | null;
    expected_return: string | null;
    destination: string | null;
    created_at: string;
    updated_at: string;
  }[]>(
    `SELECT id, ticket_number, request_type, reason, status,
            expected_departure, expected_return, destination,
            created_at, updated_at
     FROM public.staff_requests
     WHERE staff_id = $1
       AND status NOT IN ('rejected','cancelled','expired','overdue')
     ORDER BY created_at DESC
     LIMIT 10`,
    [auth.userId]
  );

  // ── Recent announcements / circulars ─────────────────────────────────
  const announcementRows = await query<{
    id: string;
    title: string;
    message: string | null;
    priority: string;
    is_published: boolean;
    expires_at: string | null;
    created_at: string;
  }[]>(
    `SELECT id, title, message, priority, is_published,
            expires_at::text AS expires_at,
            created_at::text AS created_at
     FROM public.announcements
     WHERE (expires_at IS NULL OR expires_at >= NOW())
       AND is_published = TRUE
     ORDER BY created_at DESC
     LIMIT 5`
  );

  // ── Attendance exceptions (missed-scan corrections / disputes) ───────
  const exceptionRows = await query<{
    id: string;
    date: string;
    reason: string;
    status: string;
    created_at: string;
  }[]>(
    `SELECT id, date::text AS date, reason, status,
            created_at::text AS created_at
     FROM public.attendance_disputes
     WHERE person_id = $1 AND date = $2::date
       AND status NOT IN ('DISMISSED')
     ORDER BY created_at DESC`,
    [auth.userId, date]
  );

  const todayStatus = {
    date,
    current_time: new Date().toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour12: false,
    }),
    assigned_shift: assignedShift,
    shift_start: shiftStart,
    shift_end: shiftEnd,
    attendance_status: attendanceStatus,
    first_check_in: firstCheckIn,
    last_movement: lastMovement,
    total_recorded_duration_minutes: firstCheckIn && lastCheckOut
      ? Math.round(
          (new Date(lastCheckOut).getTime() - new Date(firstCheckIn).getTime()) /
            (1000 * 60)
        )
      : null,
    tasks_assigned: tasks.length,
    tasks_completed: tasks.filter((t) => t.status === "completed").length,
    tasks_pending: tasks.filter(
      (t) => t.status === "assigned" || t.status === "acknowledged"
    ).length,
    tasks_overdue: overdueTasks.length,
  };

  return ok({
    today_status: todayStatus,
    activity_timeline: events.map((e) => ({
      time: e.timestamp,
      event: `${e.direction === "IN" ? "Check-in" : "Check-out"} at ${
        e.location_name ?? "campus"
      }`,
      source: "system",
      status: e.verification_status as "verified" | "pending" | "disputed",
      traceable_to: e.id,
    })),
    assigned_tasks: tasks.filter(
      (t) => t.status === "assigned" || t.status === "acknowledged"
    ),
    completed_tasks: tasks.filter((t) => t.status === "completed"),
    in_progress_tasks: tasks.filter((t) => t.status === "in_progress"),
    pending_tasks: tasks.filter((t) => t.status === "assigned"),
    overdue_tasks: overdueTasks,
    attendance_exceptions: exceptionRows,
    pending_requests: requestRows,
    important_announcements: announcementRows,
  });
}, {
  route: "/api/staff/my-day",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff_my_day", maxRequests: 60 },
  csrf: false,
});
