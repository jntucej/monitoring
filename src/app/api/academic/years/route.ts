import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicYear, CreateYearInput } from "@/contracts/classes";

interface YearDbRow {
  code: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  created_at: string;
}

function toYear(r: YearDbRow): AcademicYear {
  return {
    code: r.code,
    startDate: r.start_date,
    endDate: r.end_date,
    isCurrent: r.is_current,
    createdAt: r.created_at,
  };
}

export const GET = withMutationGuard(async () => {
  const res = await query<YearDbRow>(
    `SELECT code, start_date, end_date, is_current, created_at
     FROM public.academic_years
     ORDER BY code`
  );
  return ok(res.rows.map(toYear));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateYearInput;

  if (!body.code || !body.startDate || !body.endDate) {
    return fail("VALIDATION_ERROR", "code, startDate, and endDate are required", 400);
  }

  // If marking as current, unset others first
  if (body.isCurrent) {
    await query(`UPDATE public.academic_years SET is_current = FALSE`);
  }

  const { rows } = await query<YearDbRow>(
    `INSERT INTO public.academic_years (code, start_date, end_date, is_current)
     VALUES ($1, $2, $3, $4)
     RETURNING code, start_date, end_date, is_current, created_at`,
    [body.code.toUpperCase(), body.startDate, body.endDate, body.isCurrent ?? false]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Academic year already exists", 409);
  }

  return ok(toYear(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
