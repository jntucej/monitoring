import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicProgram, CreateProgramInput } from "@/contracts/classes";

interface ProgramDbRow {
  code: string;
  name: string;
  duration_years: number;
  is_active: boolean;
}

function toProgram(r: ProgramDbRow): AcademicProgram {
  return {
    code: r.code,
    name: r.name,
    durationYears: r.duration_years,
    isActive: r.is_active,
    // academic_programs has no created_at/updated_at columns; use empty strings
    // so the AcademicProgram contract shape is preserved.
    createdAt: "",
    updatedAt: "",
  };
}

export const GET = withMutationGuard(async () => {
  const res = await query<ProgramDbRow>(
    `SELECT code, name, duration_years, is_active
     FROM public.academic_programs
     ORDER BY code`
  );
  return ok(res.rows.map(toProgram));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateProgramInput;

  if (!body.code || !body.name || !body.durationYears) {
    return fail("VALIDATION_ERROR", "code, name, and durationYears are required", 400);
  }

  const { rows } = await query<ProgramDbRow>(
    `INSERT INTO public.academic_programs (code, name, duration_years)
     VALUES ($1, $2, $3)
     ON CONFLICT (code) DO NOTHING
     RETURNING code, name, duration_years, is_active`,
    [body.code.toUpperCase(), body.name, body.durationYears]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Program already exists", 409);
  }

  return ok(toProgram(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
