import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicRegulation, CreateRegulationInput } from "@/contracts/classes";

interface RegulationDbRow {
  code: string;
  program_code: string;
  effective_from: string;
  is_active: boolean;
}

function toRegulation(r: RegulationDbRow): AcademicRegulation {
  return {
    code: r.code,
    programCode: r.program_code,
    effectiveFrom: r.effective_from,
    isActive: r.is_active,
  };
}

export const GET = withMutationGuard(async () => {
  const res = await query<RegulationDbRow>(
    `SELECT code, program_code, effective_from, is_active
     FROM public.academic_regulations
     ORDER BY code`
  );
  return ok(res.rows.map(toRegulation));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateRegulationInput;

  if (!body.code || !body.programCode || !body.effectiveFrom) {
    return fail("VALIDATION_ERROR", "code, programCode, and effectiveFrom are required", 400);
  }

  const { rows } = await query<RegulationDbRow>(
    `INSERT INTO public.academic_regulations (code, program_code, effective_from, is_active)
     VALUES ($1, $2, $3, $4)
     RETURNING code, program_code, effective_from, is_active`,
    [body.code.toUpperCase(), body.programCode.toUpperCase(), body.effectiveFrom, body.isActive ?? true]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Regulation already exists", 409);
  }

  return ok(toRegulation(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
