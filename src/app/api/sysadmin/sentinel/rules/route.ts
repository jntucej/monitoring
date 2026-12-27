import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

/**
 * GET /api/sysadmin/sentinel/rules — the active sentinel detection-rule catalog
 * (read-only). The worker's sweep evaluates these specs against live
 * operational tables; this route just returns the catalog so the UI can show
 * "which rules are firing and what they mean."
 *
 * Auth: the rule catalog (keys, specs, severities, dedupe windows) is
 * defensive intelligence — exposing it unauthenticated hands an attacker a
 * map of which anomalies the system detects. Guarded to authenticated users,
 * matching the sibling /api/sysadmin/sentinel/{incidents,sweep} routes.
 */
export const GET = withAuthorization(async () => {
  try {
    const { rows } = await query(
      `SELECT rule_key, name, description, spec, severity, dedupe_window_minutes, active
         FROM public.sentinel_rules
        WHERE active = TRUE
        ORDER BY rule_key`
    );
    return ok({ rules: rows, count: rows.length });
  } catch (e) {
    return fail("INTERNAL_ERROR", "failed to list sentinel rules", 500, { cause: e });
  }
}, {});
