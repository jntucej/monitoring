import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { EntryMode, CreateEntryModeInput } from "@/contracts/classes";

interface EntryModeDbRow {
  code: string;
  program_code: string;
  label: string;
  starting_year_of_study: number;
  duration_years: number;
}

function toEntryMode(r: EntryModeDbRow): EntryMode {
  return {
    code: r.code,
    programCode: r.program_code,
    label: r.label,
    startingYearOfStudy: r.starting_year_of_study,
    durationYears: r.duration_years,
  };
}

export const GET = withMutationGuard(async () => {
  const res = await query<EntryModeDbRow>(
    `SELECT code, program_code, label, starting_year_of_study, duration_years
     FROM public.entry_modes
     ORDER BY code`
  );
  return ok(res.rows.map(toEntryMode));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateEntryModeInput;

  if (!body.code || !body.programCode || !body.label) {
    return fail("VALIDATION_ERROR", "code, programCode, and label are required", 400);
  }

  const { rows } = await query<EntryModeDbRow>(
    `INSERT INTO public.entry_modes (code, program_code, label, starting_year_of_study, duration_years)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING code, program_code, label, starting_year_of_study, duration_years`,
    [
      body.code.toUpperCase(),
      body.programCode.toUpperCase(),
      body.label,
      body.startingYearOfStudy ?? 1,
      body.durationYears ?? 4,
    ]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Entry mode already exists", 409);
  }

  return ok(toEntryMode(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
