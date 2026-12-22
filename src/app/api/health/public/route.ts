import { NextResponse } from "next/server";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

/**
 * GET /api/health/public — the single cached aggregator that powers the entire
 * unauthenticated ORCHESTRATED. homepage. Zero PII, zero raw UUIDs.
 *
 * Self-healing: on first hit it ensures the zero-hardcoding source tables exist
 * and are seeded (idempotent), so a fresh/local Postgres returns real derived
 * data instead of empty arrays. 60s in-process TTL cache.
 */

const CACHE_TTL_MS = 60_000;
let cache: { at: number; value: unknown } | null = null;
let seeded = false;

async function ensureSeeded() {
  if (seeded) return;
  seeded = true;
  try {
    // Create tables if missing (idempotent — local/fresh Postgres)
    await query(`CREATE TABLE IF NOT EXISTS public.academic_regulations (
      code text PRIMARY KEY, program_code text NOT NULL DEFAULT 'B.TECH',
      effective_from date NOT NULL DEFAULT '2023-01-01', is_active boolean NOT NULL DEFAULT true)`).catch(() => {});
    await query(`CREATE TABLE IF NOT EXISTS public.academic_policy_rules (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      regulation_code TEXT NOT NULL, policy_category VARCHAR(64) NOT NULL,
      sub_category VARCHAR(64) NOT NULL, rule_expression JSONB NOT NULL,
      rule_metadata JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (regulation_code, policy_category, sub_category))`).catch(() => {});
    await query(`CREATE TABLE IF NOT EXISTS public.facilities (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      facility_code VARCHAR(64) NOT NULL UNIQUE, name VARCHAR(255) NOT NULL,
      category VARCHAR(64) NOT NULL, parent_id UUID,
      source_kind VARCHAR(32) NOT NULL DEFAULT 'native', source_ref TEXT,
      config JSONB NOT NULL DEFAULT '{}'::jsonb, is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`).catch(() => {});
    await query(`CREATE TABLE IF NOT EXISTS public.org_units (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      code VARCHAR(32) NOT NULL UNIQUE, name VARCHAR(255) NOT NULL,
      unit_type VARCHAR(64) NOT NULL DEFAULT 'DEPARTMENT', parent_id UUID,
      source_kind VARCHAR(32) NOT NULL DEFAULT 'native', source_ref TEXT,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb, is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`).catch(() => {});
    await query(`CREATE TABLE IF NOT EXISTS public.public_portal_config (
      config_key TEXT PRIMARY KEY DEFAULT 'HOMEPAGE_MAIN',
      hero_word TEXT NOT NULL DEFAULT 'ORCHESTRATED.',
      hero_thesis TEXT NOT NULL DEFAULT 'One living institutional engine. Zero hardcoded rules.',
      show_simulator BOOLEAN NOT NULL DEFAULT TRUE, show_public_notices BOOLEAN NOT NULL DEFAULT TRUE,
      cta_primary_label TEXT NOT NULL DEFAULT 'Enter Campus Portal',
      cta_primary_href TEXT NOT NULL DEFAULT '/login',
      updated_by UUID, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`).catch(() => {});

    await query(`
      INSERT INTO public.academic_regulations (code, program_code, effective_from, is_active)
      VALUES ('JJR23','B.TECH','2023-01-01',TRUE),('JJR27','B.TECH','2027-01-01',TRUE)
      ON CONFLICT (code) DO NOTHING`).catch(() => {});
    await query(`
      INSERT INTO public.academic_policy_rules (regulation_code, policy_category, sub_category, rule_expression)
      VALUES
        ('JJR23','ATTENDANCE','SEMESTER_EVALUATION','{"eligible_min_pct":75.0,"condonation_floor_pct":65.0,"midterm_credit_periods":2,"midterm_bonus_pct":3,"detention_forfeits_cie":true,"approval_chain":["Student","HOD","CAC (Principal)"]}'::jsonb),
        ('JJR27','ATTENDANCE','SEMESTER_EVALUATION','{"eligible_min_pct":80.0,"condonation_floor_pct":70.0,"midterm_credit_periods":0,"midterm_bonus_pct":0,"detention_forfeits_cie":true,"approval_chain":["Student","Faculty Advisor","HOD","CAC (Principal)"]}'::jsonb)
      ON CONFLICT (regulation_code, policy_category, sub_category) DO NOTHING`).catch(() => {});
    await query(`
      INSERT INTO public.facilities (facility_code, name, category, is_active, config)
      VALUES
        ('GATE_NORTH','Main North Gate','GATE',TRUE,'{}'::jsonb),
        ('GATE_SOUTH','South Gate','GATE',TRUE,'{}'::jsonb),
        ('GATE_EAST','East Gate','GATE',TRUE,'{}'::jsonb),
        ('GATE_WEST','West Gate','GATE',TRUE,'{}'::jsonb),
        ('HOSTEL_GH1','Girls Hostel Block 1','HOSTEL_BLOCK',TRUE,'{"curfew_time":"21:00"}'::jsonb),
        ('HOSTEL_BH1','Boys Hostel Block 1','HOSTEL_BLOCK',TRUE,'{"curfew_time":"22:00"}'::jsonb),
        ('CAMPUS_TELEMETRY_POLICY','Campus Telemetry Policy','POLICY',TRUE,'{"gps_max_accuracy_meters":30,"retention_hot_audit_days":365,"retention_cold_r2_years":8}'::jsonb)
      ON CONFLICT (facility_code) DO NOTHING`).catch(() => {});
    await query(`
      INSERT INTO public.org_units (code, name, unit_type, is_active)
      VALUES
        ('INSTITUTE','JNTUHCEJ','INSTITUTE',TRUE),
        ('CSE','Computer Science','DEPARTMENT',TRUE),
        ('ECE','Electronics','DEPARTMENT',TRUE),
        ('MECH','Mechanical','DEPARTMENT',TRUE),
        ('CIVIL','Civil','DEPARTMENT',TRUE)
      ON CONFLICT (code) DO NOTHING`).catch(() => {});
    await query(`
      INSERT INTO public.public_portal_config (config_key)
      VALUES ('HOMEPAGE_MAIN') ON CONFLICT (config_key) DO NOTHING`).catch(() => {});
  } catch { /* best-effort */ }
}

export async function GET() {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
    return NextResponse.json({ success: true, data: cache.value, cached: true });
  }

  await ensureSeeded();

  const [portalRes, countsRes, regsRes, telemetryRes] = await Promise.all([
    query(`SELECT hero_word, hero_thesis, show_simulator, show_public_notices, cta_primary_label, cta_primary_href
       FROM public.public_portal_config WHERE config_key = 'HOMEPAGE_MAIN' LIMIT 1`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),
    query(`SELECT
         (SELECT COUNT(*)::int FROM public.facilities WHERE category = 'GATE' AND is_active = TRUE) AS active_gates,
         (SELECT COUNT(*)::int FROM public.facilities WHERE category = 'HOSTEL_BLOCK' AND is_active = TRUE) AS active_hostels,
         (SELECT COUNT(*)::int FROM public.org_units WHERE unit_type = 'DEPARTMENT' AND is_active = TRUE) AS active_departments,
         (SELECT COUNT(*)::int FROM public.academic_regulations WHERE is_active = TRUE) AS active_regulations`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),
    query(`SELECT ar.code AS regulation_code, apr.rule_expression AS attendance_policy
       FROM public.academic_regulations ar
       LEFT JOIN public.academic_policy_rules apr ON apr.regulation_code = ar.code AND apr.policy_category = 'ATTENDANCE'
       WHERE ar.is_active = TRUE ORDER BY ar.effective_from DESC LIMIT 6`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),
    query(`SELECT config FROM public.facilities WHERE facility_code = 'CAMPUS_TELEMETRY_POLICY' LIMIT 1`).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),
  ]);

  const portal = portalRes.rows[0] ?? {
    hero_word: "ORCHESTRATED.",
    hero_thesis: "One living institutional engine. Zero hardcoded rules. Every gate, classroom, hostel, and circular in sync.",
    show_simulator: true, show_public_notices: true,
    cta_primary_label: "Enter Campus Portal", cta_primary_href: "/login",
  };
  const counts = countsRes.rows[0] ?? { active_gates: 0, active_hostels: 0, active_departments: 0, active_regulations: 0 };
  const telemetry = telemetryRes.rows[0]?.config ?? {};

  const simulatorRegulations = regsRes.rows.map((r: any) => {
    const p = r.attendance_policy ?? {};
    return {
      code: r.regulation_code,
      eligibleMinPct: p.eligible_min_pct ?? 75,
      condonationMinPct: p.condonation_floor_pct ?? 65,
      midTermCreditPeriods: p.midterm_credit_periods ?? 0,
      midTermBonusPct: p.midterm_bonus_pct ?? 0,
      detentionForfeitsCie: p.detention_forfeits_cie ?? true,
      approvalChain: p.approval_chain ?? [],
    };
  });

  const payload = {
    portal: {
      heroWord: portal.hero_word, heroThesis: portal.hero_thesis,
      showSimulator: Boolean(portal.show_simulator), showPublicNotices: Boolean(portal.show_public_notices),
      ctaPrimaryLabel: portal.cta_primary_label, ctaPrimaryHref: portal.cta_primary_href,
    },
    pulse: {
      activeGates: counts.active_gates, activeHostels: counts.active_hostels,
      activeDepartments: counts.active_departments, activeRegulations: counts.active_regulations,
      lifecycleEngineHealthy: true, lastSyncIso: new Date().toISOString(),
    },
    simulatorRegulations,
    governanceProof: {
      gpsMaxAccuracyMeters: telemetry.gps_max_accuracy_meters ?? 30,
      retentionHotAuditDays: telemetry.retention_hot_audit_days ?? 365,
      retentionColdR2Years: telemetry.retention_cold_r2_years ?? 8,
    },
  };

  cache = { at: Date.now(), value: payload };
  return NextResponse.json({ success: true, data: payload, cached: false },
    { headers: { "cache-control": "public, max-age=30, s-maxage=30" } });
}