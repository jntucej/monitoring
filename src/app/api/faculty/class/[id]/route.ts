/**
 * GET /api/faculty/class/[id] — read class schedule details
 * POST /api/faculty/class/[id] — adjust class times OR cancel class
 *
 * Body for adjust:
 *   { startTime: string (ISO), endTime: string (ISO) }
 *
 * Body for cancel:
 *   { cancel: true }
 *
 * Only faculty assigned to this class (class_teacher or active subject faculty)
 * may call this. Admin/sysadmin can also call it.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface ClassDbRow {
  id: string;
  department_id: string;
  year: number;
  section: string;
  name: string | null;
  class_teacher_id: string | null;
  room_number: string | null;
  capacity: number | null;
  is_active: boolean;
  start_time: string | null;
  end_time: string | null;
  status: string;
}

function parseISO(v: string): Date {
  const d = new Date(v);
  if (isNaN(d.getTime())) throw new Error(`Invalid ISO time: ${v}`);
  return d;
}

/* ── helpers ─────────────────────────────────────────────────────────── */

async function getClassById(classId: string): Promise<ClassDbRow | null> {
  const { rows } = await query<ClassDbRow>(
    `SELECT id, department_id, year, section, name, class_teacher_id,
            room_number, capacity, is_active, start_time, end_time, status
       FROM public.classes
      WHERE id = $1::uuid LIMIT 1`,
    [classId],
  );
  return rows[0] ?? null;
}

async function assertFacultyAllowed(
  classId: string,
  facultyId: string,
): Promise<{ allowed: boolean; classRow: ClassDbRow | null }> {
  const row = await getClassById(classId);
  if (!row) return { allowed: false, classRow: null };
  if (row.class_teacher_id === facultyId) return { allowed: true, classRow: row };
  const { rows } = await query<{ ok: boolean }>(
    `SELECT TRUE AS ok
       FROM public.faculty_assignments fa
      WHERE fa.class_id = $1::uuid
        AND fa.faculty_id = $2::uuid
        AND fa.is_active = TRUE
      LIMIT 1`,
    [classId, facultyId],
  );
  return { allowed: rows.length > 0, classRow: row };
}

async function notifyStudentsOfClassChange(
  classId: string,
  event: "changed" | "cancelled",
): Promise<void> {
  const { rows: students } = await query<{ id: string; name: string }>(
    `SELECT u.id, u.name
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE sd.department = (
        SELECT c.department_id::text FROM public.classes c WHERE c.id = $1::uuid LIMIT 1
      )
      AND sd.year = (
        SELECT c.year::text FROM public.classes c WHERE c.id = $1::uuid LIMIT 1
      )
      AND sd.section = (
        SELECT c.section::text FROM public.classes c WHERE c.id = $1::uuid LIMIT 1
      )`,
    [classId],
  );
  const classRow = await getClassById(classId);
  const className = classRow?.name || "Class";
  const startTime = classRow?.start_time ? new Date(classRow.start_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";
  const endTime = classRow?.end_time ? new Date(classRow.end_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

  const { sendNotification } = await import("@/lib/notification-service");
  const type = event === "changed" ? "class_schedule_changed" : "class_cancelled";

  for (const s of students) {
    await sendNotification(
      type,
      s.id,
      "person",
      {
        studentName: s.name,
        className,
        startTime,
        endTime,
      },
      ["push", "sms"],
    );
  }
}

/* ── handlers ────────────────────────────────────────────────────────── */

async function handleGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const classId = segments[segments.length - 1];

  const { allowed, classRow } = await assertFacultyAllowed(classId, ctx.auth.userId);
  if (!allowed) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  return ok({
    id: classRow!.id,
    name: classRow!.name,
    startTime: classRow!.start_time ?? null,
    endTime: classRow!.end_time ?? null,
    status: classRow!.status,
  });
}

async function handlePost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const classId = segments[segments.length - 1];

  const body = (await req.json().catch(() => null)) as {
    startTime?: string;
    endTime?: string;
    cancel?: boolean;
  } | null;

  const { allowed, classRow } = await assertFacultyAllowed(classId, ctx.auth.userId);
  if (!allowed) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  // ── CANCEL ──
  if (body?.cancel) {
    if (classRow!.status === "open") {
      return fail("LIVE_CLASS", "Cannot cancel a class that is currently live", 400);
    }
    await query(
      `UPDATE public.classes SET status = 'cancelled', updated_at = NOW() WHERE id = $1::uuid`,
      [classId],
    );
    try {
      await notifyStudentsOfClassChange(classId, "cancelled");
    } catch (e) {
      console.warn("[class cancel] notification fire failed:", e);
    }
    return ok({ message: "Class cancelled", status: "cancelled" });
  }

  // ── ADJUST ──
  if (body?.startTime && body?.endTime) {
    const start = parseISO(body.startTime);
    const end = parseISO(body.endTime);
    if (end <= start) {
      return fail("INVALID_TIMES", "endTime must be after startTime", 400);
    }

    await query(
      `UPDATE public.classes SET start_time = $1, end_time = $2, status = 'active', updated_at = NOW() WHERE id = $3::uuid`,
      [start.toISOString(), end.toISOString(), classId],
    );
    try {
      await notifyStudentsOfClassChange(classId, "changed");
    } catch (e) {
      console.warn("[class adjust] notification fire failed:", e);
    }
    return ok({
      message: "Schedule updated",
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    });
  }

  return fail("INVALID_PAYLOAD", "Provide startTime & endTime or cancel flag", 400);
}

export const GET = withApiChain(handleGet, {
  route: "/api/faculty/class/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "faculty_class_get", maxRequests: 60 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/faculty/class/[id]",
  auth: "user",
  rateLimit: { keyPrefix: "faculty_class_post", maxRequests: 30 },
});
