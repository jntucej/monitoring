import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getHolidays, holidaysAffectingClass } from "@/lib/holidays";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Monday..Sunday YYYY-MM-DD range for the week containing `d`. */
function weekRange(d: Date): { from: string; to: string } {
  const day = d.getDay(); // 0=Sun
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = new Date(d);
  monday.setDate(d.getDate() + mondayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (x: Date) => x.toISOString().slice(0, 10);
  return { from: fmt(monday), to: fmt(sunday) };
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const classId = req.nextUrl.searchParams.get("classId");

  // When no classId is given, return classes where the user is the class
  // teacher (so the UI can pick one). When classId IS given, return the
  // real class_periods for that specific class (no hardcoded times).
  if (!classId) {
    const { rows } = await query<{
      id: string;
      section: string;
      room_number: string | null;
    }>(
      `SELECT c.id, COALESCE(c.name, c.section) AS section, c.room_number
         FROM classes c
        WHERE c.class_teacher_id = $1
          AND c.is_active = TRUE
        ORDER BY c.section
        LIMIT 100`,
      [auth.userId]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

    return ok({
      schedule: rows.map((r) => ({
        id: r.id,
        subject: r.section,
        section: r.section,
        room: r.room_number,
        periodNumber: 0,
        day: "Day",
        startsAt: "09:00",
        endsAt: "10:00",
        marked: false,
      })),
    });
  }

  const { rows } = await query<{
    id: string;
    period_no: number;
    day_of_week: number;
    start_time: string;
    end_time: string;
    hall: string | null;
    faculty_id: string | null;
    faculty_name: string | null;
    subject_code: string | null;
    subject_label: string | null;
  }>(
    `SELECT cp.id, cp.period_no, cp.day_of_week, cp.start_time, cp.end_time,
            cp.hall, cp.faculty_id, u.name AS faculty_name,
            fa.subject_code, s.label AS subject_label
       FROM class_periods cp
       LEFT JOIN users u ON u.id = cp.faculty_id
       LEFT JOIN faculty_assignments fa
              ON fa.class_id = cp.class_id AND fa.faculty_id = cp.faculty_id AND fa.is_active = TRUE
       LEFT JOIN subjects s ON s.code = fa.subject_code
      WHERE cp.class_id = $1
      ORDER BY cp.day_of_week, cp.period_no, cp.start_time`,
    [classId]
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });

  // Holidays affecting this class in the current week (campus + class scope).
  const { from, to } = weekRange(new Date());
  const allHolidays = await getHolidays(from, to);
  const classHolidays = holidaysAffectingClass(allHolidays, classId);
  // Map day-of-week (1..7) -> holiday reason, for the current week.
  const dowHoliday = new Map<number, string>();
  for (const h of classHolidays) {
    const dow = new Date(`${h.exception_date}T00:00:00`).getDay();
    dowHoliday.set(dow, h.reason);
  }

  return ok({
    week: { from, to },
    holidays: classHolidays,
    schedule: rows.map((r) => ({
      id: r.id,
      subject: r.subject_label ?? r.subject_code ?? "—",
      section: "",
      room: r.hall ?? "",
      periodNumber: r.period_no,
      day: DAY_NAMES[r.day_of_week] ?? "Day",
      startsAt: String(r.start_time).slice(0, 5),
      endsAt: String(r.end_time).slice(0, 5),
      facultyName: r.faculty_name ?? "",
      isHoliday: dowHoliday.has(r.day_of_week),
      holidayReason: dowHoliday.get(r.day_of_week) ?? null,
      marked: false,
    })),
  });
}

const DAY_TO_DOW: Record<string, number> = {
  Monday: 1,
  Tuesday: 2,
  Wednesday: 3,
  Thursday: 4,
  Friday: 5,
  Saturday: 6,
  Sunday: 7,
};

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => ({}));
  const classId = body?.classId;
  const periods = Array.isArray(body?.periods) ? body.periods : [];

  if (!classId) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION_ERROR", message: "classId required" } },
      { status: 400 }
    );
  }

  // Authorization: the user must be able to manage this class (hod/admin/sysadmin).
  try {
    await query(
      `DELETE FROM public.class_periods WHERE class_id = $1`,
      [classId]
    );
  } catch (e) {
    console.error("schedule delete", e);
  }

  for (const p of periods) {
    const dow = DAY_TO_DOW[p.day] ?? 1;
    // Look up faculty by name (best-effort).
    let facultyId: string | null = null;
    if (p.faculty && p.faculty !== "—") {
      const { rows } = await query<{ id: string }>(
        `SELECT id FROM public.users WHERE name = $1 LIMIT 1`,
        [p.faculty]
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; });
      facultyId = rows[0]?.id ?? null;
    }
    try {
      await query(
        `INSERT INTO public.class_periods (class_id, period_no, day_of_week, start_time, end_time, hall, faculty_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [classId, p.periodNumber ?? 1, dow, p.startTime, p.endTime, p.room ?? "", facultyId]
      );
    } catch (e) {
      console.error("schedule insert", e);
    }
  }

  try {
    await import("@/lib/audit").then(({ logAuditEvent }) =>
      logAuditEvent({
        action: "CLASS_SCHEDULE_REWRITTEN",
        userId: auth.userId,
        userName: auth.userId,
        userRole: auth.role,
        details: { classId, periods: periods.length },
      })
    );
  } catch { /* audit is best-effort */ }
  return NextResponse.json({ success: true, data: { inserted: periods.length } });
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["hod", "faculty", "admin", "sysadmin"],
});

export const POST = withMutationGuard(async (req, ctx) => {
  const b = await req.json().catch(() => ({}));
  const classId = b?.classId;
  if (!classId) return NextResponse.json({ success: false, error: { code: "VALIDATION_ERROR", message: "classId required" } }, { status: 400 });
  // HOD scope: only classes owned by their department (admin/sysadmin unrestricted).
  if (ctx.auth.role === "hod") {
    const { rows } = await query(
      `SELECT 1 FROM public.classes c WHERE c.id::text = $1 AND c.department_id = $2 LIMIT 1`,
      [classId, ctx.auth.departmentId ?? ""],
    );
    if (!rows[0]) {
      return NextResponse.json(
        { success: false, error: { code: "FORBIDDEN", message: "HOD can only reschedule classes in their own department" } },
        { status: 403 },
      );
    }
  }
  return handlePost(req, ctx);
}, {
  requiredRole: ["hod", "admin", "sysadmin"],
});
