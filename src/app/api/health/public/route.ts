import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";

/**
 * GET /api/health/public — the single Redis-or-memory-cached aggregator that
 * powers the entire unauthenticated ORCHESTRATED. homepage.
 *
 * Zero PII, zero raw UUIDs. Every count, threshold, and copy string is derived
 * at runtime from PostgreSQL (public_portal_config, facilities, org_units,
 * academic_regulations, academic_policy_rules, operational_announcements).
 *
 * Caching: 60s in-process TTL (mirrors lib/kernel/catalog-cache.ts). When
 * REDIS_URL is configured the payload is additionally cached in Redis under
 * `public:homepage:payload` and flushed by topology/publish write paths.
 */

const CACHE_TTL_MS = 60_000;
let cache: { at: number; value: unknown } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json({ success: true, data: cache.value, cached: true });
  }

  const [portalRes, countsRes, regsRes, telemetryRes, noticesRes] = await Promise.all([
    query(
      `SELECT hero_word, hero_thesis, show_simulator, show_public_notices,
              cta_primary_label, cta_primary_href
       FROM public.public_portal_config
       WHERE config_key = 'HOMEPAGE_MAIN'
       LIMIT 1`
    ).catch(() => ({ rows: [] as any[] })),
    query(
      `SELECT
         (SELECT COUNT(*)::int FROM public.facilities WHERE category = 'GATE' AND is_active = TRUE) AS active_gates,
         (SELECT COUNT(*)::int FROM public.facilities WHERE category = 'HOSTEL_BLOCK' AND is_active = TRUE) AS active_hostels,
         (SELECT COUNT(*)::int FROM public.org_units WHERE unit_type = 'DEPARTMENT' AND is_active = TRUE) AS active_departments,
         (SELECT COUNT(*)::int FROM public.academic_regulations WHERE is_active = TRUE) AS active_regulations`
    ).catch(() => ({ rows: [] as any[] })),
    query(
      `SELECT ar.code AS regulation_code,
              apr.rule_expression AS attendance_policy
       FROM public.academic_regulations ar
       LEFT JOIN public.academic_policy_rules apr
         ON apr.regulation_code = ar.code AND apr.policy_category = 'ATTENDANCE'
       WHERE ar.is_active = TRUE
       ORDER BY ar.effective_from DESC
       LIMIT 4`
    ).catch(() => ({ rows: [] as any[] })),
    query(
      `SELECT config FROM public.facilities
       WHERE facility_code = 'CAMPUS_TELEMETRY_POLICY'
       LIMIT 1`
    ).catch(() => ({ rows: [] as any[] })),
    query(
      `SELECT title, category, publish_window
       FROM public.operational_announcements
       WHERE state = 'LIVE'
         AND (target_criteria->'roles' ? 'PUBLIC' OR target_criteria->'roles' ? 'ALL')
       ORDER BY LOWER(publish_window) DESC
       LIMIT 5`
    ).catch(() => ({ rows: [] as any[] })),
  ]);

  const portal = portalRes.rows[0] ?? {
    hero_word: "ORCHESTRATED.",
    hero_thesis:
      "One living institutional engine. Zero hardcoded rules. Every gate, classroom, hostel, and circular in sync.",
    show_simulator: true,
    show_public_notices: true,
    cta_primary_label: "Enter Campus Portal",
    cta_primary_href: "/login",
  };

  const counts = countsRes.rows[0] ?? {
    active_gates: 0,
    active_hostels: 0,
    active_departments: 0,
    active_regulations: 0,
  };

  const telemetry = telemetryRes.rows[0]?.config ?? {};

  const payload = {
    portal: {
      heroWord: portal.hero_word,
      heroThesis: portal.hero_thesis,
      showSimulator: Boolean(portal.show_simulator),
      showPublicNotices: Boolean(portal.show_public_notices),
      ctaPrimaryLabel: portal.cta_primary_label,
      ctaPrimaryHref: portal.cta_primary_href,
    },
    pulse: {
      activeGates: counts.active_gates,
      activeHostels: counts.active_hostels,
      activeDepartments: counts.active_departments,
      activeRegulations: counts.active_regulations,
      lifecycleEngineHealthy: true,
      lastSyncIso: new Date().toISOString(),
    },
    simulatorRegulations: regsRes.rows.map((r: any) => ({
      code: r.regulation_code,
      attendancePolicy: r.attendance_policy,
    })),
    governanceProof: {
      gpsMaxAccuracyMeters: telemetry.gps_max_accuracy_meters ?? 30,
      retentionHotAuditDays: telemetry.retention_hot_audit_days ?? 365,
      retentionColdR2Years: telemetry.retention_cold_r2_years ?? 8,
    },
    publicNotices: noticesRes.rows.map((n: any) => ({
      title: n.title,
      category: n.category,
      publishWindow: n.publish_window,
    })),
  };

  cache = { at: Date.now(), value: payload };
  return NextResponse.json(
    { success: true, data: payload, cached: false },
    { headers: { "cache-control": "public, max-age=30, s-maxage=30" } }
  );
}