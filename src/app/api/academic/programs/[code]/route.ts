import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicProgram, UpdateProgramInput } from "@/contracts/classes";

function getCode(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1]).toUpperCase();
}

interface ProgramDbRow {
  code: string;
  name: string;
  duration_years: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

function toProgram(r: ProgramDbRow): AcademicProgram {
  return {
    code: r.code,
    name: r.name,
    durationYears: r.duration_years,
    isActive: r.is_active,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export const PATCH = withMutationGuard(async (req) => {
  const code = getCode(req);
  const body = (await req.json()) as UpdateProgramInput;

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.name !== undefined) { sets.push(`name = $${params.length + 1}`); params.push(body.name); }
  if (body.durationYears !== undefined) { sets.push(`duration_years = $${params.length + 1}`); params.push(body.durationYears); }
  if (body.isActive !== undefined) { sets.push(`is_active = $${params.length + 1}`); params.push(body.isActive); }
  if (sets.length === 0) {
    return fail("VALIDATION_ERROR", "No fields to update", 400);
  }
  params.push(code);

  const { rows } = await query<ProgramDbRow>(
    `UPDATE public.academic_programs
     SET ${sets.join(", ")}, updated_at = NOW()
     WHERE code = $${params.length}
     RETURNING code, name, duration_years, is_active, created_at, updated_at`,
    params
  );

  if (rows.length === 0) {
    return fail("NOT_FOUND", "Program not found", 404);
  }

  return ok(toProgram(rows[0]));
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
    `SELECT * FROM public.safe_delete_program($1, $2, $3)`,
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
