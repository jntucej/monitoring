// /api/student/timetable
//
// GET — the student's read-only weekly timetable. Days, slot times, rooms and
// subjects come from the published Zero-Hardcoded timetable
// (`institution.timetable_entries` → allocation → template) with holiday +
// SKIP_PERIODS/CANCEL_ALL exclusions applied. When no published entries exist
// for the student's sections the legacy `public.class_periods` clock is used
// as fallback, preserving the original response contract either way.
//
// Query: ?week=YYYY-MM-DD (optional, defaults to the current IST week). The
// endpoint returns the weekly schedule; the anchor date is echoed back so the
// UI can show "week of X".

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { getHolidays, holidayDateMap, type Holiday } from "@/lib/holidays";
import type { AuthContext } from "@/lib/authContext";
import { TIMETABLE_TENANT_ID } from "@/lib/timetable-roles";
import { toISTDateForCron } from "@/lib/class-session";
import { shortDayLabel, weekDatesMondayFirst } from "@/lib/timetable-slots";
import { log } from "@/lib/log";
import {
  evaluateSlotExclusions,
  loadFeedExclusions,
  loadPublishedSlots,
  loadUserNames,
  resolveStudentFeedSections,
} from "@/lib/timetable-feed";

interface TimetablePeriod {
  classId: string;
  className: string | null;
  periodNo: number;
  start: string;
  end: string;
  slotLabel: string | null;
  hall: string | null;
  faculty: string;
  subject: string | null;
  status: string;
}

interface TimetableDay {
  dayOfWeek: number;
  label: string;
  isHoliday: boolean;
  holidayReason: string | null;
  periods: TimetablePeriod[];
}

function buildHolidayDateMap(
  holidays: Holiday[],
  targetIds: Set<string>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of holidays) {
    if (h.target_type === "campus") {
      map.set(h.exception_date, h.reason);
    }
  }
  for (const h of holidays) {
    if (h.target_type === "class" && targetIds.has(String(h.target_id))) {
      map.set(h.exception_date, h.reason);
    }
  }
  return map;
}

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const week = req.nextUrl.searchParams.get("week");
  const today = toISTDateForCron(new Date());
  const anchor = week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : today;
  const weekDates = weekDatesMondayFirst(anchor); // Mon..Sun
  const allHolidays = await getHolidays(
    weekDates[0],
    weekDates[weekDates.length - 1],
  );

  // ── Primary source: published Zero-Hardcoded timetable ────────────────────
  const sectionIds = await resolveStudentFeedSections(
    TIMETABLE_TENANT_ID,
    auth.userId,
  );
  const published = sectionIds.length
    ? await loadPublishedSlots({ tenantId: TIMETABLE_TENANT_ID, sectionIds })
    : null;

  if (published) {
    const exclusions = await loadFeedExclusions(weekDates);
    const targetIds = new Set<string>(sectionIds);
    for (const slot of published) {
      if (slot.classId) targetIds.add(slot.classId);
      if (slot.sectionId) targetIds.add(slot.sectionId);
    }
    const holidayByDate = buildHolidayDateMap(allHolidays, targetIds);
    const facultyNames = await loadUserNames(
      published
        .map((slot) => slot.facultyId)
        .filter((id): id is string => Boolean(id)),
    );

    const days: TimetableDay[] = Array.from({ length: 7 }, (_, jsDow) => {
      const dowIso = jsDow === 0 ? 7 : jsDow;
      const date = weekDates[dowIso - 1];
      const holidayReason = holidayByDate.get(date) ?? null;
      const periods: TimetablePeriod[] = [];
      for (const slot of published) {
        if (slot.weekdayIso !== dowIso) continue;
        const excluded = evaluateSlotExclusions(slot, date, exclusions);
        if (excluded.isHoliday || excluded.isSkipped || excluded.isCancelled)
          continue;
        periods.push({
          classId: slot.classId ?? slot.sectionId,
          className:
            slot.className ?? `${slot.year ?? ""}-${slot.section ?? ""}`,
          periodNo: slot.periodNo,
          start: slot.start,
          end: slot.end,
          slotLabel: slot.slotLabel,
          hall: slot.room,
          faculty: slot.facultyId
            ? (facultyNames.get(slot.facultyId) ?? "TBA")
            : "TBA",
          subject: slot.subjectCode || slot.subjectName || null,
          status: "PUBLISHED",
        });
      }
      return {
        dayOfWeek: jsDow,
        label: shortDayLabel(date),
        isHoliday: holidayReason != null,
        holidayReason,
        periods,
      };
    });

    return ok({
      week: week ?? today,
      holidays: allHolidays,
      days,
    });
  }

  // ── Fallback: legacy class_periods clock ──────────────────────────────────
  const classRes = await query<{ class_id: string }>(
    `SELECT class_id FROM public.student_details WHERE user_id = $1
     UNION
     SELECT class_id FROM public.course_enrollments WHERE student_id = $1`,
    [auth.userId],
  ).catch(async () => {
    const fallback = await query<{ class_id: string }>(
      `SELECT class_id FROM public.student_details WHERE user_id = $1`,
      [auth.userId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { class_id: string }[] }; });
    return { rows: (fallback as { rows: { class_id: string }[] }).rows ?? [] };
  });

  const classIds = classRes.rows.map((r) => r.class_id);
  if (classIds.length === 0) {
    return ok({ week: week ?? today, days: [] });
  }

  const rows = await query<{
    class_id: string;
    class_name: string | null;
    year: number | null;
    section: string | null;
    period_no: number;
    day_of_week: number;
    start_time: string;
    end_time: string;
    hall: string | null;
    faculty_name: string | null;
    subject_code: string | null;
    slot_status: string | null;
  }>(
    `SELECT cp.class_id,
            c.name AS class_name, c.year, c.section,
            cp.period_no, cp.day_of_week,
            to_char(cp.start_time, 'HH24:MI') AS start_time,
            to_char(cp.end_time, 'HH24:MI') AS end_time,
            cp.hall, cp.slot_status,
            COALESCE(u.name, 'TBA') AS faculty_name,
            (SELECT fa.subject_code FROM public.faculty_assignments fa
               WHERE fa.class_id = cp.class_id AND fa.faculty_id = cp.faculty_id
               LIMIT 1) AS subject_code
       FROM public.class_periods cp
       JOIN public.classes c ON c.id = cp.class_id
       LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = ANY($1::uuid[])
        AND cp.slot_status IN ('SCHEDULED', 'CONFIRMED')
      ORDER BY cp.day_of_week, cp.start_time`,
    [classIds],
  ).catch(() => ({
    rows: [] as {
      class_id: string;
      class_name: string | null;
      year: number | null;
      section: string | null;
      period_no: number;
      day_of_week: number;
      start_time: string;
      end_time: string;
      hall: string | null;
      faculty_name: string | null;
      subject_code: string | null;
      slot_status: string | null;
    }[],
  }));

  // Union of class-scoped holiday maps across the student's classes + campus.
  const holidayMap = new Map<string, string>();
  for (const h of allHolidays.filter((x) => x.target_type === "campus")) {
    holidayMap.set(h.exception_date, h.reason);
  }
  for (const cid of classIds) {
    for (const [d, reason] of holidayDateMap(allHolidays, cid)) {
      if (d !== undefined && reason !== undefined) holidayMap.set(d, reason);
    }
  }

  const days: TimetableDay[] = Array.from({ length: 7 }, (_, dow) => {
    const dowIso = dow === 0 ? 7 : dow;
    const date = weekDates[dowIso - 1];
    const holidayReason = holidayMap.get(date) ?? null;
    return {
      dayOfWeek: dow,
      label: shortDayLabel(date),
      isHoliday: holidayReason != null,
      holidayReason,
      periods: rows.rows
        .filter((r) => r.day_of_week === dow)
        .map((r) => ({
          classId: r.class_id,
          className: r.class_name ?? `${r.year}-${r.section}`,
          periodNo: r.period_no,
          start: r.start_time,
          end: r.end_time,
          slotLabel: null,
          hall: r.hall,
          faculty: r.faculty_name ?? "TBA",
          subject: r.subject_code,
          status: r.slot_status ?? "SCHEDULED",
        })),
    };
  });

  return ok({
    week: week ?? today,
    holidays: allHolidays,
    days,
  });
}

export const GET = withApiChain(implGet, { route: "/api/student/timetable" });
