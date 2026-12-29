import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicBranch, CreateBranchInput } from "@/contracts/classes";

interface BranchDbRow {
  code: string;
  short_name: string;
  full_name: string;
  merged_into: string | null;
  effective_from: string;
  effective_to: string | null;
  is_active: boolean;
}

function toBranch(r: BranchDbRow): AcademicBranch {
  return {
    code: r.code,
    shortName: r.short_name,
    fullName: r.full_name,
    mergedInto: r.merged_into,
    effectiveFrom: r.effective_from,
    effectiveTo: r.effective_to,
    isActive: r.is_active,
  };
}

export const GET = withMutationGuard(async () => {
  const res = await query<BranchDbRow>(
    `SELECT code, short_name, full_name, merged_into, effective_from, effective_to, is_active
     FROM public.academic_branches
     ORDER BY code`
  );
  return ok(res.rows.map(toBranch));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

export const POST = withMutationGuard(async (req) => {
  const body = (await req.json()) as CreateBranchInput;

  if (!body.code || !body.shortName || !body.fullName) {
    return fail("VALIDATION_ERROR", "code, shortName, and fullName are required", 400);
  }

  const { rows } = await query<BranchDbRow>(
    `INSERT INTO public.academic_branches (code, short_name, full_name, merged_into, effective_from, effective_to, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING code, short_name, full_name, merged_into, effective_from, effective_to, is_active`,
    [
      body.code.toUpperCase(),
      body.shortName,
      body.fullName,
      body.mergedInto ?? null,
      body.effectiveFrom ?? '2007-01-01',
      body.effectiveTo ?? null,
      body.isActive ?? true,
    ]
  );

  if (rows.length === 0) {
    return fail("DUPLICATE", "Branch already exists", 409);
  }

  return ok(toBranch(rows[0]), 201);
}, { requiredRole: ["admin", "sysadmin", "hod"] });
