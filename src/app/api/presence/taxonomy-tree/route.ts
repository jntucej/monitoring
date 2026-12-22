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

  // Build per-person resolved taxonomy from ledger + resolver.
  const { rows: ledger } = await query<{ person_id: string; candidate_type: string; department_code: string | null; presence_status: string; first_in_at: string | null; last_out_at: string | null; net_face_time_mins: number }>(
    `SELECT person_id::text, candidate_type, department_code, presence_status, first_in_at::text, last_out_at::text, net_face_time_mins
     FROM public.daily_face_time_ledger WHERE ledger_date = $1`, [date],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any }; });

  // Resolve taxonomy for each person (DB-driven).
  const nodes = new Map<string, { total: number; present: number; absent: number; on_pass: number; unmatched: number }>();
  const keyFor = (p: any, resolved: any) => {
    const ct = resolved.candidateType || p.candidate_type;
    const parts = [ct];
    const def = defs.get(ct) ?? [];
    for (const f of def) parts.push(String(resolved.resolvedPath?.[f] ?? "Unspecified"));
    return parts.join("||");
  };

  const uncategorized = { total: 0, present: 0, absent: 0, missing_field_breakdown: {} as Record<string, number> };

  for (const p of ledger) {
    const resolved = await resolvePersonTaxonomy(p.person_id);
    if (!resolved.isCategorized) {
      uncategorized.total += 1;
      if (p.presence_status === "PRESENT" || p.presence_status === "IN_CAMPUS") uncategorized.present += 1;
      else uncategorized.absent += 1;
      for (const mf of resolved.missingFields) {
        uncategorized.missing_field_breakdown[mf] = (uncategorized.missing_field_breakdown[mf] ?? 0) + 1;
      }
      continue;
    }
    const k = keyFor(p, resolved);
    const cur = nodes.get(k) ?? { total: 0, present: 0, absent: 0, on_pass: 0, unmatched: 0 };
    cur.total += 1;
    if (p.presence_status === "PRESENT" || p.presence_status === "IN_CAMPUS") cur.present += 1;
    else if (p.presence_status === "ON_PASS") cur.on_pass += 1;
    else if (p.presence_status === "UNMATCHED_PUNCH") cur.unmatched += 1;
    else cur.absent += 1;
    nodes.set(k, cur);
  }

  // Build nested tree from flat keys.
  const tree: Record<string, unknown> = {};
  for (const [k, v] of nodes) {
    const parts = k.split("||");
    let cursor: any = tree;
    for (let i = 0; i < parts.length; i++) {
      if (!cursor[parts[i]]) cursor[parts[i]] = i === parts.length - 1 ? { ...v } : {};
      cursor = cursor[parts[i]];
      if (i === parts.length - 1) Object.assign(cursor, v);
    }
  }

  return ok({
    date, taxonomy_schema: Object.fromEntries(defs), tree,
    uncategorized_summary: uncategorized,
    policyVersion: "catalog-v1", freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role,
  });
}

export const GET = withAuthorization(handleGet, {});
