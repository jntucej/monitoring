// src/app/api/admin/allocation-windows/route.ts
// Admin: list all allocation windows.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<{
    window_id: string;
    curriculum_section_id: string;
    cohort_label: string;
    status: string;
    opens_at: string;
    closes_at: string;
    seat_rule: string;
    source_type: string;
  }>(
    `SELECT window_id::text, curriculum_section_id::text, cohort_label,
            status, opens_at, closes_at, seat_rule, source_type
       FROM public.allocation_windows
      ORDER BY created_at DESC`
  );
  return ok({
    windows: rows.map((r) => ({
      window_id: r.window_id,
      curriculum_section_id: r.curriculum_section_id,
      cohort_label: r.cohort_label,
      status: r.status,
      opens_at: r.opens_at,
      closes_at: r.closes_at,
      seat_rule: r.seat_rule,
      source_type: r.source_type,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/allocation-windows",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
