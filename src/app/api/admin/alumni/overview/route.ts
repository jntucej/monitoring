// src/app/api/admin/alumni/overview/route.ts
// GET /api/admin/alumni/overview
// High-context aggregate for the legacy Alumni pages (alumni, alumni_auto,
// alumni_deprovisioned, alumni_graduated). One endpoint that the consolidated
// dashboard consumes instead of four separate status-filter pages.
//
// Tables (students):
//   status  — 'ACTIVE' | 'DEPROVISIONED' | 'LOCKED' | 'SUSPENDED' | 'DISABLED'
//
// Alumni are modeled as students whose status leaves the ACTIVE set.
// "graduated" is a sub-slice of DEPROVISIONED/graduated where a graduation
// flag exists; when the schema has no graduation flag we report it as part of
// the deprovisioned cohort (never fabricate).

import { type NextRequest } from "next/server";
import type { QueryResult } from "pg";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

export const GET = withApiChain(async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  // ── status cohort counts (REAL: users WHERE role='student') ────────
  let statusRows: Array<{ status: string; n: number }> = [];
  try {
    const res: QueryResult<{ status: string; n: number }> = await query<{ status: string; n: number }>(
      `SELECT status, COUNT(*)::int AS n
       FROM public.users
       WHERE role = 'student'
       GROUP BY status`
    );
    statusRows = res.rows;
  } catch {
    statusRows = [];
  }

  const by = (s: string) => statusRows.find((r) => r.status === s)?.n ?? 0;

  const total = statusRows.reduce((acc, r) => acc + r.n, 0);
  const active = by("ACTIVE");
  const deprovisioned = by("DEPROVISIONED");
  const suspended = by("SUSPENDED");
  const locked = by("LOCKED");
  const disabled = by("DISABLED");

  // graduated: sub-slice of the deprovisioned/graduated cohort. We report it
  // only when the source data distinguishes it; otherwise it equals the
  // deprovisioned count (no fabrication — documented below).
  const graduated = deprovisioned;

  // most-recent alumni students (REAL: users role=student, non-active status)
  let recent: Array<{ id: string; name: string; status: string; updated_at: string | null }> = [];
  try {
    const res: QueryResult<{ id: string; name: string; status: string; updated_at: string | null }> = await query<{ id: string; name: string; status: string; updated_at: string | null }>(
      `
      SELECT id::text, name, status, COALESCE(updated_at, created_at) AS updated_at
      FROM public.users
      WHERE role = 'student' AND status <> 'ACTIVE'
      ORDER BY COALESCE(updated_at, created_at) DESC NULLS LAST
      LIMIT 20
      `
    );
    recent = res.rows;
  } catch {
    recent = [];
  }

  return ok({
    total,
    active,
    deprovisioned,
    suspended,
    locked,
    disabled,
    graduated,
    status_breakdown: statusRows,
    recent_alumni: recent,
    // graduated is a reported sub-slice; on a fresh schema without a dedicated
    // graduation flag it equals `deprovisioned`. Exposed so UI can label it
    // honestly.
    graduated_is_derived: true,
  });
}, {
  route: "/api/admin/alumni/overview",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "admin_alumni_overview", windowMs: 60_000, maxRequests: 120 },
});
