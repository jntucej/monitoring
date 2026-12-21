import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { loadHierarchyDefinitions, resolvePersonTaxonomy } from "@/lib/presence/taxonomy-resolver";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const date = new URL(req.url).searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const defs = await loadHierarchyDefinitions();

  // People with a gate punch today (or ledger row) who are uncategorized.
  const { rows } = await query<{ person_id: string; candidate_type: string; department_code: string | null; presence_status: string; last_punch_at: string | null; first_in_at: string | null }>(
    `SELECT person_id::text, candidate_type, department_code, presence_status, last_punch_at::text, first_in_at::text
     FROM public.daily_face_time_ledger WHERE ledger_date = $1`, [date],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any }; });

  // Also include users with no ledger row but no role assignment at all.
  const { rows: noRole } = await query<{ person_id: string; display_name: string | null }>(
    `SELECT id::text, name AS display_name FROM public.users WHERE role IS NULL OR role = '' LIMIT 100`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any }; });

  const uncat: any[] = [];
  for (const r of rows) {
    const resolved = await resolvePersonTaxonomy(r.person_id);
    if (!resolved.isCategorized) {
      uncat.push({
        person_id: r.person_id, candidate_type: r.candidate_type,
        presence_status: r.presence_status, last_punch_at: r.last_punch_at ?? r.first_in_at,
        missing_taxonomy_fields: resolved.missingFields,
        resolvedPath: resolved.resolvedPath,
        suggested: { available_fields: defs.get(resolved.candidateType) ?? [] },
      });
    }
  }
  for (const nr of noRole) {
    if (!uncat.some((u) => u.person_id === nr.person_id)) {
      uncat.push({ person_id: nr.person_id, candidate_type: "", presence_status: "ABSENT", last_punch_at: null, missing_taxonomy_fields: ["role"], resolvedPath: { role: null }, suggested: { available_fields: [...defs.keys()] } });
    }
  }

  return ok({ date, rows: uncat, counts: { total: uncat.length, present: uncat.filter((u) => u.presence_status === "PRESENT").length }, taxonomy_schema: Object.fromEntries(defs), policyVersion: "catalog-v1", freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});
