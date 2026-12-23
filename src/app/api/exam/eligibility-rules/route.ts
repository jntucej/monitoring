// /api/exam/eligibility-rules/route.ts
// controller_examinations configures the eligibility rules (STEP 3.6):
// attendance %, fee dues = 0, academic status ACTIVE. Rules are stored in
// config_exam_eligibility_rules; the exam eligibility agent (Phase 1)
// precomputes the signed manifest from these rules 24h before each exam.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

const RULES_TABLE = `public.config_exam_eligibility_rules`;

async function implGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query<{ min_attendance_pct: string; condonation_min_pct: string | null; require_fees_paid: boolean; require_academic_active: boolean; updated_at: string }>(
    `SELECT min_attendance_pct, condonation_min_pct, require_fees_paid, require_academic_active, updated_at
       FROM ${RULES_TABLE} ORDER BY id LIMIT 1`,
  );
  if (rows.length === 0) {
    // Defaults when the table has no row yet.
    return ok({ rules: { minAttendancePct: 75, condonationMinPct: 65, requireFeesPaid: true, requireAcademicActive: true } });
  }
  const r = rows[0];
  return ok({ rules: {
    minAttendancePct: Number(r.min_attendance_pct),
    condonationMinPct: r.condonation_min_pct != null ? Number(r.condonation_min_pct) : null,
    requireFeesPaid: r.require_fees_paid,
    requireAcademicActive: r.require_academic_active,
    updatedAt: r.updated_at,
  }});
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const body = (await req.json().catch(() => null)) as {
    minAttendancePct?: number;
    requireFeesPaid?: boolean;
    requireAcademicActive?: boolean;
  } | null;
  if (!body) return fail("VALIDATION_ERROR", "JSON body required", 400);
  const minPct = body.minAttendancePct ?? 75;
  if (typeof minPct !== "number" || !Number.isFinite(minPct) || minPct < 0 || minPct > 100) {
    return fail("VALIDATION_ERROR", "minAttendancePct must be 0..100", 400);
  }
  const requireFeesPaid = body.requireFeesPaid ?? true;
  const requireAcademicActive = body.requireAcademicActive ?? true;

  // The table is a single-row source of truth. Update the existing row when
  // present (so GET ORDER BY id LIMIT 1 sees the change) and only insert when
  // empty — an ON CONFLICT (id) upsert without an explicit id would silently
  // append duplicate rows instead of updating the live policy.
  const existing = await query<{ id: number }>(
    `SELECT id FROM ${RULES_TABLE} ORDER BY id LIMIT 1`,
  );
  if (existing.rows.length > 0) {
    await query(
      `UPDATE ${RULES_TABLE}
          SET min_attendance_pct = $1, require_fees_paid = $2,
              require_academic_active = $3, updated_at = now()
        WHERE id = $4`,
      [minPct, requireFeesPaid, requireAcademicActive, existing.rows[0].id],
    );
  } else {
    await query(
      `INSERT INTO ${RULES_TABLE} (min_attendance_pct, require_fees_paid, require_academic_active)
       VALUES ($1, $2, $3)`,
      [minPct, requireFeesPaid, requireAcademicActive],
    );
  }
  await recordMutationAudit({
    actorId: auth.userId, roleContext: auth.role, action: "exam_eligibility_rules_update",
    resource: "exam_eligibility_rules",
    afterState: { minAttendancePct: minPct, requireFeesPaid, requireAcademicActive },
  });
  return ok({ rules: { minAttendancePct: minPct, requireFeesPaid, requireAcademicActive, updatedAt: new Date().toISOString() } });
}

export const GET = withApiChain(implGet, {
  route: "/api/exam/eligibility-rules",
  auth: "user",
  requiredRole: ["controller_examinations", "oie", "exam_branch", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "exam-elig-get", maxRequests: 20, windowMs: 60_000 },
});

export const POST = withRateLimit(
  withMutationGuard(implPost, { requiredRole: ["controller_examinations", "admin", "sysadmin"] }),
  { keyPrefix: "exam-elig-post", maxRequests: 5, windowMs: 60_000 },
);
