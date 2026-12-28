import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicBranch, UpdateBranchInput } from "@/contracts/classes";

function getCode(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1]).toUpperCase();
}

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

export const PATCH = withMutationGuard(async (req) => {
  const code = getCode(req);
  const body = (await req.json()) as UpdateBranchInput;

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.shortName !== undefined) { sets.push(`short_name = $${params.length + 1}`); params.push(body.shortName); }
  if (body.fullName !== undefined) { sets.push(`full_name = $${params.length + 1}`); params.push(body.fullName); }
  if (body.mergedInto !== undefined) { sets.push(`merged_into = $${params.length + 1}`); params.push(body.mergedInto); }
  if (body.effectiveFrom !== undefined) { sets.push(`effective_from = $${params.length + 1}`); params.push(body.effectiveFrom); }
  if (body.effectiveTo !== undefined) { sets.push(`effective_to = $${params.length + 1}`); params.push(body.effectiveTo); }
  if (body.isActive !== undefined) { sets.push(`is_active = $${params.length + 1}`); params.push(body.isActive); }
  if (sets.length === 0) {
    return fail("VALIDATION_ERROR", "No fields to update", 400);
  }
  params.push(code);

  const { rows } = await query<BranchDbRow>(
    `UPDATE public.academic_branches
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE code = $${params.length}
     RETURNING code, short_name, full_name, merged_into, effective_from, effective_to, is_active`,
    params
  );

  if (rows.length === 0) {
    return fail("NOT_FOUND", "Branch not found", 404);
  }

  return ok(toBranch(rows[0]));
}, { requiredRole: ["admin", "sysadmin"] });

export const DELETE = withMutationGuard(async (req, { auth }) => {
  const code = getCode(req);
  const reason = req.nextUrl.searchParams.get("reason") || undefined;

  const { rows } = await query<{
    can_delete: boolean;
    impact_count: number;
    impacts: unknown;
    snapshot_id: string;
    message: string;
  }>(
    `SELECT * FROM public.safe_delete_branch($1, $2, $3)`,
    [code, auth.userId, reason]
  );

  if (!rows[0].can_delete) {
    return fail("PROTECTED_DELETE", rows[0].message, 409, {
      impacts: rows[0].impacts,
      impactCount: rows[0].impact_count,
    });
  }

  return ok({
    canDelete: true,
    impactCount: rows[0].impact_count,
    impacts: rows[0].impacts,
    snapshotId: rows[0].snapshot_id,
    message: rows[0].message,
  });
}, { requiredRole: ["admin", "sysadmin"] });
