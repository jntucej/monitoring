// src/app/api/admin/config-center/overview/route.ts
// GET /api/admin/config-center/overview
// High-context aggregate for the legacy Config pages (subjects, exit-reasons,
// custom-reasons, navigation, feature-flags). One endpoint that reports counts
// + recent items so the consolidated dashboard can show a Config Center module
// without stacking five separate config pages.
//
// Sources (real tables when present, else empty):
//   public.subjects            — subject catalog
//   public.navigation          — dynamic navigation items (may not exist on
//                                fresh installs -> handled with try/catch)
//   public.system_settings     — feature flags + config keys
//
// Counts are REAL; lists are capped. Missing tables degrade to 0 / [] (never
// fabricate).

import { type NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function countOrZero(sql: string, params?: unknown[]): Promise<number> {
  try {
    const r = await query<{ n: number }>(sql, params);
    return (r.rows[0] as { n?: number })?.n ?? 0;
  } catch {
    return 0;
  }
}

export const GET = withApiChain(async (_req: NextRequest, _ctx: { auth: AuthContext }): Promise<Response> => {
  // subjects (REAL: public.subjects, active only)
  const subjects_total = await countOrZero(`SELECT COUNT(*)::int AS n FROM public.subjects`);
  const subjects_active = await countOrZero(
    `SELECT COUNT(*)::int AS n FROM public.subjects WHERE is_active = TRUE`
  );
  let recent_subjects: Array<Record<string, unknown>> = [];
  try {
    const recentRes = await query<Record<string, unknown>>(
      `SELECT code, label, department_id, is_active, sort_order
       FROM public.subjects
       ORDER BY sort_order, code
       LIMIT 15`
    );
    recent_subjects = recentRes.rows;
  } catch {
    recent_subjects = [];
  }

  // navigation (REAL: public.navigation if present; fresh installs may lack it)
  const nav_total = await countOrZero(`SELECT COUNT(*)::int AS n FROM public.navigation`);

  // feature flags (REAL: public.system_settings, key like 'feature_flag%')
  const flags_total = await countOrZero(
    `SELECT COUNT(*)::int AS n FROM public.system_settings WHERE lower(key) LIKE '%feature%' OR lower(key) LIKE '%flag%'`
  );

  // exit reasons / custom reasons live in config storage (not a single table on
  // a fresh install) — report presence via system_settings config keys.
  const exit_reasons_keys = await countOrZero(
    `SELECT COUNT(*)::int AS n FROM public.system_settings WHERE lower(key) LIKE '%exit_reason%'`
  );
  const custom_reasons_keys = await countOrZero(
    `SELECT COUNT(*)::int AS n FROM public.system_settings WHERE lower(key) LIKE '%custom_reason%'`
  );

  return ok({
    subjects: { total: subjects_total, active: subjects_active, recent: recent_subjects },
    navigation: { total: nav_total },
    feature_flags: { total: flags_total },
    exit_reasons: { keys: exit_reasons_keys },
    custom_reasons: { keys: custom_reasons_keys },
  });
}, {
  route: "/api/admin/config-center/overview",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "admin_config_center_overview", windowMs: 60_000, maxRequests: 120 },
});
