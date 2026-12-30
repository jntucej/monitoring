// src/app/api/admin/academic-policy-rules/route.ts
// GET /api/admin/academic-policy-rules — academic policy rules for admin composite modules.
// Admin/sysadmin only. Reads from public.academic_policy_rules.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, rule_name, rule_type, rule_value, scope, department_id,
              academic_year_id, is_active, created_at, updated_at
       FROM public.academic_policy_rules
       ORDER BY rule_name`
    ).catch((err) => {
      log.error({ msg: "admin.academic.policy.rules.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    return ok({
      count: rows.length,
      rules: rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        ruleName: row.rule_name,
        ruleType: row.rule_type,
        ruleValue: row.rule_value,
        scope: row.scope,
        departmentId: row.department_id,
        academicYearId: row.academic_year_id,
        isActive: row.is_active,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      })),
    });
  } catch (err) {
    console.error("admin/academic-policy-rules GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load academic policy rules.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
