import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { loadHierarchyDefinitions, resolvePersonTaxonomy } from "@/lib/presence/taxonomy-resolver";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const status = url.searchParams.get("presence_status") ?? "ALL";
  const defs = await loadHierarchyDefinitions();

  const { rows } = await query<{ person_id: string; candidate_type: string; department_code: string | null; first_in_at: string | null; last_out_at: string | null; net_face_time_mins: number; presence_status: string; compliance_state: string; gross_dwell_mins: number; expected_target_mins: number | null; weekly_face_time_mins: number; current_presence_state: string; is_anomaly: boolean }>(
    `SELECT person_id::text, candidate_type, department_code, first_in_at::text, last_out_at::text,
            net_face_time_mins, presence_status, compliance_state,
            gross_dwell_mins, expected_target_mins, weekly_face_time_mins, current_presence_state,
            (compliance_state <> 'ON_TRACK' AND compliance_state <> 'ABSENT') AS is_anomaly
     FROM public.daily_face_time_ledger WHERE ledger_date = $1 ORDER BY net_face_time_mins DESC LIMIT 500`, [date],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any }; });

  const out: any[] = [];
  for (const r of rows) {
    if (status !== "ALL" && r.presence_status !== status) continue;
    const resolved = await resolvePersonTaxonomy(r.person_id);
    // taxonomy_filters: match any backend taxonomy key in resolvedPath
    let pass = true;
    for (const [k, v] of url.searchParams.entries()) {
      if (["presence_status", "date", "taxonomy_filters"].includes(k)) continue;
      if (resolved.resolvedPath[k] && String(resolved.resolvedPath[k]) !== v) pass = false;
    }
    if (!pass) continue;
    out.push({ ...r, taxonomy: resolved.resolvedPath, isCategorized: resolved.isCategorized, missingFields: resolved.missingFields });
  }

  return ok({ date, rows: out, taxonomy_schema: Object.fromEntries(defs), policyVersion: "catalog-v1", freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});
