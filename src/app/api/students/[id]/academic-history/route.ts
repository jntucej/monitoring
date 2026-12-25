// src/app/api/students/[id]/academic-history/route.ts
// Admin-scoped study history for /admin/students/[id]:
// the student's academic placements over time from
// public.student_academic_history (versioned academic core,
// migration 20270131000033), joined to human-readable year/program/branch/
// regulation names. Read-only; the write path is the academic config module.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

function studentIdFrom(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../students/<id>/academic-history -> <id>
  const idx = segments.indexOf("academic-history");
  return idx > 0 ? segments[idx - 1] : segments[segments.length - 1] ?? "";
}

export const GET = withApiChain(async (req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  const studentId = studentIdFrom(req);
  if (!studentId || !/^[0-9a-f-]{36}$/i.test(studentId)) {
    return NextResponse.json(
      { success: false, error: { code: "VALIDATION", message: "Invalid student id" } },
      { status: 400 },
    );
  }

  try {
    const { rows } = await query<{
      academic_year: string | null;
      program: string | null;
      branch: string | null;
      entry_mode: string | null;
      regulation: string | null;
      year_of_study: number | null;
      section: string | null;
      academic_status: string | null;
      event_reason: string | null;
      effective_from: string;
      effective_to: string | null;
    }>(
      `SELECT COALESCE(ay.code, sah.academic_year_code) AS academic_year,
              COALESCE(ap.name, sah.program_code)       AS program,
              COALESCE(ab.full_name, sah.branch_code)   AS branch,
              COALESCE(em.label, sah.entry_mode_code)   AS entry_mode,
              COALESCE(ar.code, sah.regulation_code)    AS regulation,
              sah.year_of_study,
              sah.section,
              sah.academic_status,
              sah.event_reason,
              sah.effective_from::text AS effective_from,
              sah.effective_to::text   AS effective_to
         FROM public.student_academic_history sah
         LEFT JOIN public.academic_years ay ON ay.code = sah.academic_year_code
         LEFT JOIN public.academic_programs ap ON ap.code = sah.program_code
         LEFT JOIN public.academic_branches ab ON ab.code = sah.branch_code
         LEFT JOIN public.entry_modes em ON em.code = sah.entry_mode_code
         LEFT JOIN public.academic_regulations ar ON ar.code = sah.regulation_code
        WHERE sah.student_id = $1
        ORDER BY sah.effective_from DESC`,
      [studentId],
    );

    return NextResponse.json({
      success: true,
      data: {
        studentId,
        current: rows[0] ?? null,
        entries: rows,
      },
    });
  } catch (error) {
    console.error("Student academic history fetch error:", error);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Failed to load academic history" } },
      { status: 500 },
    );
  }
}, {
  route: "/api/students/[id]/academic-history",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "student_academic_history", maxRequests: 120 },
});

export const dynamic = "force-dynamic";
