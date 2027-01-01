// src/app/api/classes/[id]/attendance/period/route.ts
// POST /api/classes/[id]/attendance/period — bulk-mark attendance for one
//   class period (CR or faculty). Body:
//     { date?: "YYYY-MM-DD", periodNo: number,
//       entries?: [{ personId, status, note? }],
//       csv?: "personId,status,note\n..." }
//   Returns the MarkResult (recorded/pending/autoConfirmed).
// GET  /api/classes/[id]/attendance/period?date=&periodNo= — roster for the
//   class merged with any existing per-period marks (for the marking UI).

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { isUuid } from "@/lib/utils";
import {
  markPeriod,
  confirmPending,
  resolveRoster,
  resolveClassMeta,
  getRepClasses,
  parseCsv,
  type MarkEntry,
  type AttendanceStatus,
} from "@/server/services/class-attendance-periods";

function getClassId(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../classes/<id>/attendance/period
  return decodeURIComponent(segments[segments.length - 3] ?? "");
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const classId = getClassId(req);
  if (!classId || !isUuid(classId)) return fail("VALIDATION_ERROR", "classId required", 400);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail("INVALID_BODY", "Request body must be valid JSON", 400);
  }

  const date = body.date ? String(body.date) : new Date().toISOString().slice(0, 10);
  const periodNo = Number(body.periodNo);
  if (!Number.isInteger(periodNo) || periodNo < 1) {
    return fail("VALIDATION_ERROR", "periodNo must be a positive integer", 400);
  }

  const entries: MarkEntry[] = [];
  if (Array.isArray(body.entries)) {
    for (const e of body.entries as Array<Record<string, unknown>>) {
      entries.push({
        personId: String(e.personId ?? ""),
        status: String(e.status ?? "") as AttendanceStatus,
        note: e.note == null ? null : String(e.note),
      });
    }
  }
  const csv = body.csv ? String(body.csv) : null;
  if (csv) entries.push(...parseCsv(csv));
  // If entries were provided as CSV only, parseCsv above already populated.

  try {
    const result = await markPeriod({ actor: auth, classId, date, periodNo, entries, csv: null });
    // Re-run parse not needed; entries already includes csv-parsed above? We passed csv:null to avoid double.
    // Actually we parsed csv into entries already, so pass csv:null.
    return ok(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Failed to mark attendance";
    if (msg === "CLASS_NOT_FOUND") return fail("NOT_FOUND", "Class not found", 404);
    if (msg === "NOT_CLASS_REP") return fail("FORBIDDEN", "You are not a class representative for this class", 403);
    if (msg === "FORBIDDEN") return fail("FORBIDDEN", "Not allowed", 403);
    if (msg === "FUTURE_DATE") return fail("VALIDATION_ERROR", "Cannot mark attendance for a future date", 400);
    if (msg === "PERIOD_NOT_SCHEDULED") return fail("VALIDATION_ERROR", "This period is not scheduled for the class on this day", 400);
    if (msg.startsWith("INVALID_STUDENT:")) return fail("VALIDATION_ERROR", "Unknown student for this class: " + msg.split(":")[1], 400);
    if (msg.startsWith("INVALID_STATUS:")) return fail("VALIDATION_ERROR", "Invalid status: " + msg.split(":")[1], 400);
    if (msg === "NO_ENTRIES") return fail("VALIDATION_ERROR", "No attendance entries provided", 400);
    if (msg === "CLASS_ID_REQUIRED" || msg === "INVALID_DATE" || msg === "INVALID_PERIOD") {
      return fail("VALIDATION_ERROR", msg, 400);
    }
    return fail("DOMAIN_ERROR", msg, 400);
  }
}

// GET: roster + existing marks for a class period (for the marking UI).
async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const classId = getClassId(req);
  if (!classId || !isUuid(classId)) return fail("VALIDATION_ERROR", "classId required", 400);

  const sp = new URLSearchParams(req.nextUrl.searchParams);
  const date = sp.get("date") ?? new Date().toISOString().slice(0, 10);
  const periodNo = Number(sp.get("periodNo") ?? "1");
  if (!Number.isInteger(periodNo) || periodNo < 1) {
    return fail("VALIDATION_ERROR", "periodNo must be a positive integer", 400);
  }

  // Authorization: faculty-ish or active rep for this class.
  const role = auth.role;
  const facultyish = new Set(["faculty", "hod", "vice_principal", "principal", "admin", "sysadmin"]);
  if (!facultyish.has(role)) {
    if (role !== "student") return fail("FORBIDDEN", "Not allowed", 403);
    const reps = await getRepClasses(auth.userId);
    if (!reps.has(classId)) return fail("FORBIDDEN", "Not a class representative for this class", 403);
  }

  const meta = await resolveClassMeta(classId);
  if (!meta) return fail("NOT_FOUND", "Class not found", 404);

  const roster = await resolveRoster(classId);

  // Existing marks for this class/date/period.
  const { rows } = await query<{
    person_id: string;
    status: string;
    note: string | null;
    confirmed_by: string | null;
    source: string;
    recorded_by: string;
  }>(
    `SELECT person_id, status, note, confirmed_by, source, recorded_by
       FROM public.class_attendance_periods
      WHERE class_id = $1 AND attendance_date = $2 AND period_no = $3`,
    [classId, date, periodNo],
  );
  const markMap = new Map(rows.map((r) => [r.person_id, r]));

  const merged = roster.map((s) => {
    const m = markMap.get(s.id);
    return {
      personId: s.id,
      name: s.name,
      roll: s.roll,
      status: m?.status ?? "present",
      note: m?.note ?? null,
      confirmed: m ? m.confirmed_by !== null : false,
      source: m?.source ?? null,
      recordedBy: m?.recorded_by ?? null,
      marked: !!m,
    };
  });

  return ok({
    classId,
    className: meta.name,
    date,
    periodNo,
    roster: merged,
    recordedCount: rows.length,
  });
}

export const POST = withMutationGuard(implPost, {});
export const GET = withAuthorization(handleGet);
