import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AcademicYear, UpdateYearInput } from "@/contracts/classes";

function getCode(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 1]).toUpperCase();
}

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

export const PATCH = withMutationGuard(async (req) => {
  const code = getCode(req);
  const body = (await req.json()) as UpdateYearInput;

  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.startDate !== undefined) { sets.push(`start_date = $${params.length + 1}`); params.push(body.startDate); }
  if (body.endDate !== undefined) { sets.push(`end_date = $${params.length + 1}`); params.push(body.endDate); }
  if (body.isCurrent !== undefined) {
    if (body.isCurrent) {
      await query(`UPDATE public.academic_years SET is_current = FALSE`);
    }
    sets.push(`is_current = $${params.length + 1}`); params.push(body.isCurrent);
  }
  if (sets.length === 0) {
    return fail("VALIDATION_ERROR", "No fields to update", 400);
  }
  params.push(code);

  const { rows } = await query<YearDbRow>(
    `UPDATE public.academic_years
     SET ${sets.join(", ")}
     WHERE code = $${params.length}
     RETURNING code, start_date, end_date, is_current, created_at`,
    params
  );

  if (rows.length === 0) {
    return fail("NOT_FOUND", "Academic year not found", 404);
  }

  return ok(toYear(rows[0]));
}, { requiredRole: ["admin", "sysadmin", "hod"] });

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
    `SELECT * FROM public.safe_delete_year($1, $2, $3)`,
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
}, { requiredRole: ["admin", "sysadmin", "hod"] });
