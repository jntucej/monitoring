// /api/faculty/attendance/import
// POST — CSV bulk import of attendance for one of the caller's classes.
//
// CSV columns (header row, case-insensitive):
//   roll, date, status, period
//   25JJ1A0506, 2026-12-27, present, 1
//
//   - roll    : student roll number (matches users.unique_id)
//   - date    : YYYY-MM-DD (not in the future, not older than 30 days)
//   - status  : present | absent | late | excused
//   - period  : 1..10 (optional, default 1)
//
// The class is selected BEFORE upload (not in CSV). The caller must teach
// the class. Each row is upserted (dedupe_key = personId-YYYY-MM-DD).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { log } from "@/lib/log";

const FACULTY_ROLES = new Set([
  "faculty", "hod", "deputy_warden", "oie", "exam_superintendent",
  "vice_principal", "principal", "admin", "sysadmin", "supervisor", "dean",
]);

const VALID_STATUS = new Set(["present", "absent", "late", "excused"]);

interface Row {
  roll: string;
  date: string;
  status: string;
  period: number;
}

interface RowError {
  row: number;
  roll: string;
  field: string;
  message: string;
  suggestion: string;
}

function parseCsv(text: string): string[][] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => l.split(",").map((c) => c.trim()));
}

async function assignedClassIds(auth: AuthContext): Promise<string[]> {
  const res = await query<{ class_id: string }>(
    `SELECT DISTINCT ca.class_id
       FROM public.classes c
       LEFT JOIN public.faculty_assignments fa ON fa.class_id = c.id AND fa.faculty_id = $1 AND fa.is_active
      WHERE c.class_teacher_id = $1 OR fa.faculty_id IS NOT NULL`,
    [auth.userId],
  );
  return res.rows.map((r) => r.class_id);
}

async function classRoster(classId: string): Promise<Map<string, { personId: string; name: string }>> {
  const res = await query<{ person_id: string; roll: string; name: string }>(
    `SELECT sp.person_id, u.unique_id AS roll, u.name
       FROM public.student_profiles sp
       JOIN public.users u ON u.id = sp.person_id
      WHERE sp.class_id = $1`,
    [classId],
  );
  const map = new Map<string, { personId: string; name: string }>();
  for (const r of res.rows) {
    map.set(r.roll.toLowerCase(), { personId: r.person_id, name: r.name });
  }
  return map;
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!FACULTY_ROLES.has(auth.role)) {
    return fail("FORBIDDEN", "Only faculty members can import attendance", 403);
  }

  const body = await req.json().catch(() => null) as {
    classId?: string;
    csv?: string;
  } | null;

  if (!body?.classId || !body?.csv) {
    return fail("VALIDATION_ERROR", "classId and csv are required", 400);
  }

  // Scope guard: caller must teach this class
  const allowed = await assignedClassIds(auth);
  if (!allowed.includes(body.classId)) {
    return fail("FORBIDDEN", "You are not assigned to this class", 403);
  }

  const lines = parseCsv(body.csv);
  if (lines.length === 0) {
    return fail("VALIDATION_ERROR", "The CSV file is empty. Download the sample template to get started.", 400);
  }

  // Header validation
  const header = lines[0].map((h) => h.toLowerCase().trim());
  const required = ["roll", "date", "status", "period"];
  const missing = required.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    return fail(
      "VALIDATION_ERROR",
      `Missing required column: '${missing[0]}'. Expected columns: roll, date, status, period.`,
      400,
    );
  }

  const idx = {
    roll: header.indexOf("roll"),
    date: header.indexOf("date"),
    status: header.indexOf("status"),
    period: header.indexOf("period"),
  };

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return fail("VALIDATION_ERROR", "The CSV file has no data rows. Add at least one student record.", 400);
  }
  if (dataLines.length > 500) {
    return fail("VALIDATION_ERROR", `File has ${dataLines.length} rows. Maximum is 500 per import. Split into smaller files.`, 400);
  }

  const roster = await classRoster(body.classId);
  const errors: RowError[] = [];
  const validRows: Array<{ personId: string; date: string; status: string; period: number; roll: string }> = [];
  const seen = new Set<string>();

  for (let i = 0; i < dataLines.length; i++) {
    const row = dataLines[i];
    const rowNum = i + 2; // 1-based + header
    const roll = (row[idx.roll] || "").trim();
    const date = (row[idx.date] || "").trim();
    const status = (row[idx.status] || "").trim().toLowerCase();
    const periodStr = (row[idx.period] || "1").trim();

    // Validate roll
    if (!roll) {
      errors.push({ row: rowNum, roll: "", field: "roll", message: `Row ${rowNum}: Roll number is missing.`, suggestion: "Enter the student's roll number." });
      continue;
    }
    const student = roster.get(roll.toLowerCase());
    if (!student) {
      errors.push({ row: rowNum, roll, field: "roll", message: `Row ${rowNum}: Roll '${roll}' not found in this class. Check the spelling or download the class roster.`, suggestion: "Use the 'Download Sample CSV' button to get correct roll numbers." });
      continue;
    }

    // Validate date
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push({ row: rowNum, roll, field: "date", message: `Row ${rowNum}: Date '${date}' is invalid. Use YYYY-MM-DD format (e.g., 2026-12-27).`, suggestion: "Enter the date as YYYY-MM-DD." });
      continue;
    }
    const dateObj = new Date(date);
    if (isNaN(dateObj.getTime())) {
      errors.push({ row: rowNum, roll, field: "date", message: `Row ${rowNum}: Date '${date}' is not a real date.`, suggestion: "Check the month and day values." });
      continue;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dateObj > today) {
      errors.push({ row: rowNum, roll, field: "date", message: `Row ${rowNum}: Date '${date}' is in the future. Attendance can only be marked for today or past dates.`, suggestion: "Use today's date or an earlier date." });
      continue;
    }
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    if (dateObj < thirtyDaysAgo) {
      errors.push({ row: rowNum, roll, field: "date", message: `Row ${rowNum}: Date '${date}' is more than 30 days old. Contact admin for older records.`, suggestion: "Use a date within the last 30 days." });
      continue;
    }

    // Validate status
    if (!VALID_STATUS.has(status)) {
      errors.push({ row: rowNum, roll, field: "status", message: `Row ${rowNum}: Status '${status}' is not valid.`, suggestion: "Use one of: present, absent, late, excused." });
      continue;
    }

    // Validate period
    const period = parseInt(periodStr, 10);
    if (isNaN(period) || period < 1 || period > 10) {
      errors.push({ row: rowNum, roll, field: "period", message: `Row ${rowNum}: Period '${periodStr}' is invalid.`, suggestion: "Use a number from 1 to 10." });
      continue;
    }

    // Duplicate check within file
    const key = `${roll.toLowerCase()}-${date}-${period}`;
    if (seen.has(key)) {
      errors.push({ row: rowNum, roll, field: "roll", message: `Row ${rowNum}: Duplicate — roll '${roll}' already has an entry for ${date} period ${period} in this file.`, suggestion: "Remove the duplicate row." });
      continue;
    }
    seen.add(key);

    validRows.push({ personId: student.personId, date, status, period, roll });
  }

  // Check duplicates against existing DB records
  if (validRows.length > 0) {
    const dateSet = [...new Set(validRows.map((r) => r.date))];
    const { rows: existing } = await query<{ person_id: string; date: string; period: number }>(
      `SELECT person_id, date::text, (metadata->>'period')::int AS period
         FROM public.attendance_records
        WHERE person_id = ANY($1::uuid[])
          AND date = ANY($2::date[])`,
      [validRows.map((r) => r.personId), dateSet],
    );
    const existingSet = new Set(existing.map((r) => `${r.person_id}-${r.date}-${r.period}`));
    for (const vr of validRows) {
      if (existingSet.has(`${vr.personId}-${vr.date}-${vr.period}`)) {
        errors.push({
          row: 0,
          roll: vr.roll,
          field: "duplicate",
          message: `Attendance already recorded for ${vr.roll} on ${vr.date} period ${vr.period}.`,
          suggestion: "This will update the existing record if you proceed.",
        });
      }
    }
  }

  // Persist valid rows
  let imported = 0;
  if (validRows.length > 0) {
    const values = validRows
      .map((_, i) => `($${i * 5 + 1}::uuid, $${i * 5 + 2}::date, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5}::uuid)`)
      .join(", ");
    const params: unknown[] = [];
    for (const r of validRows) {
      params.push(r.personId, r.date, r.status, `${r.personId}-${r.date}`, body.classId);
    }
    const { rowCount } = await query(
      `INSERT INTO public.attendance_records (person_id, date, status, dedupe_key, class_id)
       VALUES ${values}
       ON CONFLICT (dedupe_key) DO UPDATE SET
         status = EXCLUDED.status,
         class_id = COALESCE(attendance_records.class_id, EXCLUDED.class_id),
         updated_at = NOW()`,
      params,
    );
    imported = rowCount ?? validRows.length;
  }

  await recordMutationAudit(auth, {
    action: "ATTENDANCE_CSV_IMPORT",
    entityType: "attendance_records",
    entityId: body.classId,
    metadata: { imported, skipped: errors.length, total: dataLines.length },
  });

  return ok({
    imported,
    skipped: errors.length,
    total: dataLines.length,
    errors,
    summary: {
      total_rows: dataLines.length,
      imported,
      skipped: errors.length,
      error_count: errors.length,
    },
  });
}

export const POST = withApiChain(implPost, [withAuthorization, withRateLimit, withMutationGuard]);
