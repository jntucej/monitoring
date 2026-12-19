// src/app/api/admin/academic/route.ts
// Admin: list academic catalog items (branches, years, sections) +
// allocation windows. Replaces the hardcoded 22-line stub.
//
// Curriculum creation is at /api/admin/curricula (POST).
// Allocation-window toggle is at /api/admin/allocation-windows/[id]/toggle.
// Roster binding is at /api/admin/rosters/assign.
// Student submit is at /api/registrations/submit.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [branches, years, windows] = await Promise.all([
    query<{ code: string; short_name: string }>(
      `SELECT code, short_name FROM public.academic_branches WHERE is_active ORDER BY code`
    ),
    query<{ code: string; start_date: string; is_current: boolean }>(
      `SELECT code, start_date::text, is_current FROM public.academic_years ORDER BY code DESC`
    ),
    query<{ window_id: string; cohort_label: string; status: string }>(
      `SELECT window_id::text, cohort_label, status
         FROM public.allocation_windows
        ORDER BY created_at DESC LIMIT 50`
    ),
  ]);

  return ok({
    branches: branches.rows,
    years: years.rows,
    windows: windows.rows.map((w) => ({
      windowId: w.window_id,
      cohortLabel: w.cohort_label,
      status: w.status,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/academic",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
