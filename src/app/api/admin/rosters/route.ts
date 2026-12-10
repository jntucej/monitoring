// src/app/api/admin/rosters/route.ts
// Admin: list roster bindings (per window). GET ?windowId= filters to one
// allocation window; returns the bound students with their registration
// status + joined section + academic standing.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const windowId = req.nextUrl.searchParams.get("windowId") ?? undefined;

  const sql = `
    SELECT rb.binding_id, rb.window_id, rb.student_id, rb.ht_no, rb.name,
           rb.cgpa::float AS "cgpa", rb.advisor_id AS "advisorId", rb.status,
           rb.created_at, rb.updated_at,
           sec.section_name AS "section",
           sd.academic_status AS "academicStatus"
       FROM public.roster_bindings rb
       LEFT JOIN public.section_memberships sm ON sm.student_id = rb.student_id
       LEFT JOIN public.class_sections sec ON sec.section_id = sm.section_id
       LEFT JOIN public.student_details sd ON sd.user_id = rb.student_id
      ${windowId ? "WHERE rb.window_id = $1::uuid" : ""}
      ORDER BY rb.window_id, rb.ht_no`;
  const { rows } = await query<{
    binding_id: string;
    window_id: string;
    student_id: string;
    ht_no: string;
    name: string;
    cgpa: number;
    advisorId: string | null;
    status: string;
    created_at: string;
    updated_at: string;
    section: string | null;
    academicStatus: string | null;
  }>(sql, windowId ? [windowId] : []);

  return ok({
    roster: rows.map((r) => ({
      bindingId: r.binding_id,
      windowId: r.window_id,
      studentId: r.student_id,
      htNo: r.ht_no,
      name: r.name,
      cgpa: r.cgpa,
      advisorId: r.advisorId,
      status: r.status,
      section: r.section,
      academicStatus: r.academicStatus,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/rosters",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "principal", "vice_principal", "hod"],
});
