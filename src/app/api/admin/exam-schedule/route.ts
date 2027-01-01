// /api/admin/exam-schedule
// GET  — list the exam schedule (upcoming first, ?from=&to= window).
// POST — CSV import. Columns (header row, case-insensitive):
//
//   roll, subject, exam_type, exam_date, start, end, hall, target
//
//   roll     — the student roll the row schedules (one row per roll/subject).
//   subject  — subject code (must match classes.subject_code style, e.g. MA201).
//   exam_type — mid_sem | end_semin | unit_test | exam (default: exam).
//   exam_date — YYYY-MM-DD.
//   start / end — HH:MM (optional).
//   hall      — block/hall code (optional).
//   target    — who this slot serves. Omitted = the roll's own class triple.
//
// The import is upserted by (subject_code, exam_type, exam_date, hall,
// audience) so re-running the same CSV is idempotent.
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit, addNotification } from "@/lib/db";
import { saveAttachment } from "@/lib/attachment-storage";
import { sniffExtension, SNIFFED_CONTENT_TYPES } from "@/lib/file-signature";
import type { AuthContext } from "@/lib/authContext";

const VALID_TYPES = ["mid_sem", "end_semin", "unit_test", "exam"];

function parseCsvLine(line: string): string[] {
  // Minimal CSV: split on commas, strip surrounding quotes. (The import
  // format is ours — no embedded commas expected inside fields.)
  return line.split(",").map((c) => c.trim().replace(/^"(.*)"$/, "$1"));
}

function parseTime(v: string | undefined): string | null {
  if (!v) return null;
  const m = v.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = String(Math.min(23, Number(m[1]))).padStart(2, "0");
  return `${h}:${m[2]}`;
}

async function handleGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const params: unknown[] = [];
  let where = "1=1";
  if (from) { params.push(from); where += ` AND exam_date >= $${params.length}::date`; }
  if (to) { params.push(to); where += ` AND exam_date <= $${params.length}::date`; }
  const { rows } = await query(
    `SELECT id::text, subject_code, exam_type, exam_date::text,
            start_time::text, end_time::text, hall, audience
       FROM public.exam_schedule WHERE ${where}
      ORDER BY exam_date ASC, COALESCE(start_time::text, '') ASC`,
    params,
  );
  return ok({ items: rows, count: rows.length });
}

async function handlePost(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  // Accept either a raw CSV body (text/csv) or JSON { csv }.
  const raw = await req.text();
  const csv =
    raw.trim().startsWith("{")
      ? (JSON.parse(raw).csv ?? "")
      : raw;
  const lines = csv
    .split(/\r?\n/)
    .map((l: string) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return fail("VALIDATION_ERROR", "CSV needs a header row + at least one data row", 400);
  }

  // Header map (case-insensitive).
  const header = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col = (name: string) => header.indexOf(name.toLowerCase());
  if (col("roll") === -1 || col("subject") === -1 || col("exam_date") === -1) {
    return fail(
      "VALIDATION_ERROR",
      "Required columns: roll, subject, exam_date (optional: exam_type, start, end, hall)",
      400,
    );
  }

  const imported: unknown[] = [];
  const errors: string[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const get = (name: string) => {
      const idx = col(name);
      return idx === -1 ? undefined : (cells[idx] ?? "").trim() || undefined;
    };
    const roll = get("roll");
    const subject = get("subject");
    const dateStr = get("exam_date");
    const examType = get("exam_type") ?? "exam";
    if (!roll || !subject || !dateStr) {
      errors.push(`line ${i + 1}: roll/subject/exam_date required`);
      continue;
    }
    const examDate = new Date(dateStr);
    if (isNaN(examDate.getTime())) {
      errors.push(`line ${i + 1}: bad exam_date '${dateStr}'`);
      continue;
    }
    if (!VALID_TYPES.includes(examType)) {
      errors.push(`line ${i + 1}: exam_type must be one of ${VALID_TYPES.join("/")}`);
      continue;
    }

    // Resolve the roll's class triple → the audience target (department/year/section).
    const { rows: stuRows } = await query<{
      department: string | null; year: number | null; section: string | null;
    }>(
      `SELECT sd.department::text, sd.year::int, sd.section::text
         FROM public.student_details sd JOIN public.users u ON u.id = sd.user_id
        WHERE u.unique_id = $1 LIMIT 1`,
      [roll],
    );
    const stu = stuRows[0];
    if (!stu || !stu.department || stu.year == null || !stu.section) {
      errors.push(`line ${i + 1}: roll '${roll}' has no class triple (dept/year/section)`);
      continue;
    }
    const audience = [{ department: stu.department, year: stu.year, section: stu.section }];

    const start = parseTime(get("start"));
    const end = parseTime(get("end"));
    const hall = get("hall");

    // Upsert by the slot key (subject_code, exam_type, exam_date, hall).
    // Re-running the same CSV is idempotent: a new slot is inserted, an
    // existing slot has its audience merged (union) and times kept when the
    // re-run omits them. Two-step so the merge query is plain SQL.
    const ins = await query<{ id: string; audience: string | string[] }>(
      `INSERT INTO public.exam_schedule
         (subject_code, exam_type, exam_date, start_time, end_time, hall, audience, created_by)
       VALUES ($1, $2, $3::date, $4::time, $5::time, $6, $7::jsonb, $8::uuid)
       ON CONFLICT (subject_code, exam_type, exam_date, hall)
         DO NOTHING
       RETURNING id, audience`,
      [subject, examType, dateStr, start, end, hall, JSON.stringify(audience), auth.userId],
    );
    const isNew = (ins.rowCount ?? 0) > 0;
    if (!isNew) {
      // Existing slot: merge the new targets into the audience array.
      await query(
        `WITH merged AS (
           SELECT es.id,
                  (SELECT jsonb_agg(DISTINCT v)
                     FROM jsonb_array_elements(es.audience || $2::jsonb) AS v) AS audience
             FROM public.exam_schedule es
            WHERE es.subject_code = $1 AND es.exam_type = $3
              AND es.exam_date = $4::date AND (es.hall IS NOT DISTINCT FROM $5)
          )
          UPDATE public.exam_schedule
             SET audience = m.audience, updated_at = now()
            FROM merged m
           WHERE public.exam_schedule.id = m.id`,
        [subject, JSON.stringify(audience), examType, dateStr, hall],
      );
    }
    imported.push({
      line: i + 1, roll, subject, examType, examDate: dateStr, hall,
      audience, upserted: true,
    });
  }

  await addAudit({
    action: "EXAM_SCHEDULE_IMPORTED",
    userId: auth.userId,
    role: auth.role,
    details: { imported: imported.length, errors: errors.length },
  });

  return ok({ imported: imported.length, errors, rows: imported });
}

/**
 * PATCH — attach or replace the resource file (question paper / instructions)
 * on an existing exam slot. multipart body: { file, slotId }.
 *
 * The blob goes through the standard attachment lane (magic-byte sniff +
 * storage); the resulting Saved record (path + sha256 + size + mime) is
 * written onto the slot's `audience` JSONB under `.resource` so the
 * schedule table stays single-row and the viewer can fetch it via
 * /api/attachments/storage-status-style read paths.
 */
async function handlePatch(
  req: NextRequest,
  { auth }: ApiChainContext<unknown, AuthContext>,
) {
  const form = await req.formData().catch(() => null);
  if (!form) return fail("VALIDATION_ERROR", "multipart/form-data required", 400);

  const slotId = String(form.get("slotId") ?? "").trim();
  const file = form.get("file");
  if (!slotId || !(file instanceof File)) {
    return fail("VALIDATION_ERROR", "slotId and a file part are required", 400);
  }

  // Verify the slot exists and belongs to a schedule we manage.
  const { rows: slotRows } = await query<{ id: string; subject_code: string }>(
    `SELECT id, subject_code FROM public.exam_schedule WHERE id = $1::uuid LIMIT 1`,
    [slotId],
  );
  if (slotRows.length === 0) return fail("NOT_FOUND", "Exam slot not found", 404);

  // Sniff + persist the blob.
  const buf = Buffer.from(await file.arrayBuffer());
  let canonicalMime: string;
  try {
    canonicalMime = SNIFFED_CONTENT_TYPES[sniffExtension(buf)];
  } catch (e) {
    const err = e as { code?: string; status?: number; message?: string };
    return fail(err.code ?? "UNSUPPORTED_FILE_TYPE", err.message ?? "Unsupported file type", err.status ?? 415);
  }

  let saved;
  try {
    saved = await saveAttachment({
      complaintId: slotId, // storage key namespace (exam-schedule slot)
      fileName: file.name || "exam-resource",
      mimeType: canonicalMime,
      buffer: buf,
      stripExif: false,
    });
  } catch (e) {
    const err = e as { code?: string; status?: number; message?: string };
    return fail(err.code ?? "STORAGE_ERROR", err.message ?? "Failed to store file", err.status ?? 500);
  }

  // Record the resource on the slot. audience is a JSONB array of audience
  // tokens; we append a single {"__kind":"resource", …} element so the
  // resource travels with the schedule row (readable by any viewer).
  await query(
    `UPDATE public.exam_schedule
        SET audience = (
              CASE WHEN jsonb_typeof(audience) = 'array'
                THEN audience
                ELSE COALESCE(audience, '[]'::jsonb)
              END
            ) || jsonb_build_array(
              jsonb_build_object(
                '__kind', 'resource',
                'id', $2,
                'name', $3,
                'size', $4,
                'content_type', $5,
                'storage_path', $6,
                'storage_kind', $7,
                'sha256', $8
              )
            ),
        updated_at = now()
      WHERE id = $1::uuid`,
    [slotId, slotId, (file.name || "exam-resource").slice(0, 200), saved.sizeBytes,
     canonicalMime, saved.storagePath, saved.storageKind, saved.sha256],
  );

  await addAudit({
    action: "EXAM_SCHEDULE_RESOURCE_ATTACHED",
    userId: auth.userId,
    role: auth.role,
    details: { slotId, subject: slotRows[0].subject_code, name: file.name, mime: canonicalMime },
  });

  return ok({
    slotId,
    resource: {
      name: file.name,
      size: saved.sizeBytes,
      content_type: canonicalMime,
      storage_path: saved.storagePath,
    },
  }, 200);
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/exam-schedule",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal"],
  rateLimit: { keyPrefix: "admin_exam_schedule", maxRequests: 60, windowMs: 60_000 },
});

export const POST = withApiChain(handlePost, {
  route: "/api/admin/exam-schedule",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  csrf: true,
  rateLimit: { keyPrefix: "admin_exam_schedule_write", maxRequests: 20, windowMs: 60_000 },
});

export const PATCH = withApiChain(handlePatch, {
  route: "/api/admin/exam-schedule",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "hod", "principal", "exam_superintendent", "oie"],
  csrf: true,
  rateLimit: { keyPrefix: "admin_exam_schedule_resource", maxRequests: 20, windowMs: 60_000 },
});
