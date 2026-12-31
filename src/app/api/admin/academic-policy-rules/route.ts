// src/app/api/admin/academic-policy-rules/route.ts
// GET /api/admin/academic-policy-rules — academic policy rules for admin composite modules.
// Admin/sysadmin only. Reads from public.academic_policy_rules (real schema).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

type RuleRow = {
  id: string;
  regulation_code: string;
  policy_category: string;
  sub_category: string | null;
  rule_expression: string;
  rule_metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<RuleRow>(
      `SELECT id, regulation_code, policy_category, sub_category,
              rule_expression, rule_metadata, created_at, updated_at
       FROM public.academic_policy_rules
       ORDER BY regulation_code, created_at DESC`
    );

    return ok({
      count: rows.length,
      rules: rows.map((row) => {
        const meta = row.rule_metadata ?? {};
        return {
          id: row.id,
          ruleName: row.regulation_code,
          ruleType: row.policy_category,
          ruleValue: row.rule_expression,
          scope: row.sub_category,
          departmentId: (meta.department_id as string | null) ?? null,
          academicYearId: (meta.academic_year_id as string | null) ?? null,
          isActive: meta.is_active !== false,
          regulationCode: row.regulation_code,
          policyCategory: row.policy_category,
          subCategory: row.sub_category,
          ruleExpression: row.rule_expression,
          ruleMetadata: row.rule_metadata,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      }),
    });
  } catch (err) {
    log.error({ msg: "admin.academic.policy.rules.query.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load academic policy rules.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
