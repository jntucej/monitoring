// GET /api/integrity/inbox — "Needs Wiring" inbox (Phase B closed loop).
//
// Strictly scoped by the caller's role + live scope code: an HOD sees only
// issues routed to HODs of their department, a hostel manager only their
// blocks, a faculty only issues whose ENTITY is themselves. Receiving a
// notification never grants visibility — this endpoint re-derives scope
// from the database on every call.
//
// ?limit=&page=&status=open|all — pagination is server-bounded.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { errMsg } from "@/lib/err-msg";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { wireTargetsForRule } from "@/lib/integrity/wire";

const PRIVILEGED = ["admin", "sysadmin", "dean", "principal"];

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Math.max(Number(sp.get("limit") ?? 50) || 50, 1), 200);
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const statusFilter = sp.get("status") === "all" ? null : "open";

  const params: unknown[] = [];
  const conds: string[] = [];

  if (PRIVILEGED.includes(auth.role)) {
    // institution view — no scope condition
  } else if (auth.role === "hod") {
    // D-022: users.department_id is a TEXT code. owner_scope for HOD issues
    // is that same code (see owner.ts scopeDepartment).
    const c = await query<{ code: string | null }>(
      `SELECT u.department_id::text AS code FROM public.users u WHERE u.id = $1`,
      [auth.userId],
    );
    const mine = [c.rows[0]?.code].filter((x): x is string => Boolean(x));
    if (mine.length === 0) {
      return ok({ issues: [], total: 0, scoped: true, note: "no department bound to this HOD" });
    }
    params.push(...mine);
    const phs = mine.map((_, i) => `$${i + 1}`);
    conds.push(`owner_role = 'hod'`);
    conds.push(`owner_scope = ANY(ARRAY[${phs.join(",")}]::text[])`);
  } else if (["hostel_manager", "deputy_warden"].includes(auth.role)) {
    const c = await query<{ block: string }>(
      `SELECT DISTINCT block FROM public.hostel_rooms WHERE warden_id = $1 AND block IS NOT NULL`,
      [auth.userId],
    );
    const blocks = c.rows.map((r) => r.block);
    if (blocks.length === 0) {
      return ok({ issues: [], total: 0, scoped: true, note: "no blocks supervised" });
    }
    params.push(...blocks);
    const phs = blocks.map((_, i) => `$${i + 1}`);
    conds.push(`owner_role IN ('hostel_manager','deputy_warden')`);
    conds.push(`owner_scope = ANY(ARRAY[${phs.join(",")}]::text[])`);
  } else if (auth.role === "faculty") {
    // A faculty member's inbox = issues whose entity IS that faculty (their
    // own unwired relationships), regardless of which role owns the fix.
    conds.push(`entity_id = $1::uuid`);
    params.push(auth.userId);
  } else {
    return fail("FORBIDDEN", `Role '${auth.role}' has no integrity inbox (allowed: ${[...PRIVILEGED, "hod", "hostel_manager", "deputy_warden", "faculty"].join(", ")})`, 403);
  }

  if (statusFilter) conds.push(`status IN ('OPEN','ACKNOWLEDGED','IN_PROGRESS','REOPENED')`);
  const where = conds.length ? `WHERE ${conds.join(" AND ")}` : "";

  const rows = await query<{
    id: string; rule: string; entity_type: string; entity_id: string;
    severity: string; status: string; owner_role: string | null; owner_scope: string | null;
    detected_source: string; last_detected_at: string;
  }>(
    `SELECT id, rule, entity_type, entity_id, severity, status, owner_role, owner_scope,
            detected_source, last_detected_at
       FROM public.integrity_issues
      ${where}
      ORDER BY CASE severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, last_detected_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit],
  );
  const totalRes = await query<{ n: number }>(
    `SELECT count(*)::int AS n FROM public.integrity_issues ${where}`,
    params,
  );

  return ok({
    role: auth.role,
    scoped: !PRIVILEGED.includes(auth.role),
    page,
    limit,
    total: totalRes.rows[0]?.n ?? 0,
    issues: rows.rows.map((r) => ({
      ...r,
      wireable_targets: wireTargetsForRule(r.rule), // what POST /wire accepts; [] = forward-only
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/integrity/inbox",
  auth: "user",
  rateLimit: { keyPrefix: "integrity-inbox", maxRequests: 60, windowMs: 60_000 },
});
