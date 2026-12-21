// src/app/api/admin/regulations/route.ts
// Admin — list academic regulations with their policy-rule and binding counts.
//
//   GET /api/admin/regulations
//
// Reads only; mutations flow through /api/admin/academic-config/bulk/validate
// and /commit, and publishing flows through the principal governance workflow.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

interface RegulationRow {
  code: string;
  name: string | null;
  program_code: string;
  effective_from: string;
  effective_to_year: number | null;
  status: string;
  version: number;
  description: string | null;
  is_active: boolean;
  min_credits: number;
  max_credits: number;
  attendance_gate_pct: number;
  condonation_floor_pct: number;
  target_batches_label: string | null;
  cloned_from_code: string | null;
  policy_rule_count: number;
  binding_count: number;
  course_count: number;
  updated_at: string | null;
}

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<RegulationRow>(
    `SELECT r.code, r.name, r.program_code,
            r.effective_from::text AS effective_from,
            r.effective_to_year, r.status, r.version, r.description,
            r.is_active, r.min_credits, r.max_credits,
            r.attendance_gate_pct, r.condonation_floor_pct,
            r.target_batches_label, r.cloned_from_code,
            r.updated_at::text AS updated_at,
            (SELECT COUNT(*)::int FROM public.academic_policy_rules p
              WHERE p.regulation_code = r.code) AS policy_rule_count,
            (SELECT COUNT(*)::int FROM public.branch_regulation_bindings b
              WHERE b.regulation_code = r.code) AS binding_count,
            (SELECT COUNT(*)::int FROM public.academic_courses c
              WHERE c.regulation_code = r.code AND c.is_active) AS course_count
       FROM public.academic_regulations r
      ORDER BY r.is_active DESC, r.code`,
  );

  return ok({
    items: rows.map((r) => ({
      ...r,
      min_credits: Number(r.min_credits),
      max_credits: Number(r.max_credits),
      attendance_gate_pct: Number(r.attendance_gate_pct),
      condonation_floor_pct: Number(r.condonation_floor_pct),
    })),
    total: rows.length,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/admin/regulations",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin_regulations_list", maxRequests: 60, windowMs: 60_000 },
});
