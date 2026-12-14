import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { resolvePersonTaxonomy } from "@/lib/presence/taxonomy-resolver";
import type { AuthContext } from "@/lib/authContext";

/** POST /api/presence/uncategorized/[personId]/categorize */
async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const params = { personId: req.nextUrl.pathname.split("/").slice(-2, -1)[0] };
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;
  const candidateType = String(body.candidateType ?? "").toUpperCase();
  if (!candidateType) return fail("VALIDATION_ERROR", "candidateType is required", 400);

  const missing: string[] = [];

  await withOutboxTransaction(
    async (tx) => {
      if (candidateType === "STUDENT") {
        const dept = String(body.department_code ?? "").trim();
        const year = body.year_of_study != null ? Number(body.year_of_study) : null;
        const section = String(body.section_name ?? "").trim() || null;
        if (!dept) missing.push("department_code");
        if (!year) missing.push("year_of_study");
        if (!section) missing.push("section_name");
        await tx.query(
          `UPDATE public.student_details SET department = $2, year = $3, section = $4 WHERE user_id = $1::uuid`,
          [params.personId, dept || null, year, section],
        ).catch(() => {});
      } else {
        const unit = String(body.primary_department_or_unit ?? "").trim();
        const designation = String(body.designation ?? "").trim();
        if (!unit) missing.push("primary_department_or_unit");
        if (!designation) missing.push("designation");
        await tx.query(
          `UPDATE public.employee_details SET department_id = $2, designation = $3 WHERE user_id = $1::uuid`,
          [params.personId, unit || null, designation || null],
        ).catch(() => {});
      }
      // Upsert ledger categorization
      const today = new Date().toISOString().slice(0, 10);
      await tx.query(
        `INSERT INTO public.daily_face_time_ledger (tenant_id, person_id, candidate_type, department_code, ledger_date, is_categorized, missing_taxonomy_fields, resolved_taxonomy_path, presence_status)
         VALUES ('cej', $1::uuid, $2, $3, $4::date, $5, $6, $7::jsonb, 'PRESENT')
         ON CONFLICT (tenant_id, person_id, ledger_date) DO UPDATE
           SET is_categorized = EXCLUDED.is_categorized, missing_taxonomy_fields = EXCLUDED.missing_taxonomy_fields,
               resolved_taxonomy_path = EXCLUDED.resolved_taxonomy_path, candidate_type = EXCLUDED.candidate_type,
               presence_status = EXCLUDED.presence_status, updated_at = now()`,
        [params.personId, candidateType, String(body.department_code ?? body.primary_department_or_unit ?? "") || null, today,
         missing.length === 0, missing, JSON.stringify({ role: candidateType, ...body })],
      );
    },
    undefined, undefined,
    { tenantId: "cej", actorId: ctx.auth.userId, actorRole: ctx.auth.role, actionKey: "presence_categorize", payloadSnapshot: { personId: params.personId, candidateType } },
  );

  const resolved = await resolvePersonTaxonomy(params.personId);
  return ok({ person_id: params.personId, categorized: resolved.isCategorized, missingFields: resolved.missingFields, taxonomy: resolved.resolvedPath });
}

export const POST = withMutationGuard(handlePost, {});
