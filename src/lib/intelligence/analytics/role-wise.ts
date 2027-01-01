/**
 * src/lib/intelligence/analytics/role-wise.ts
 *
 * Role-wise analytics aggregation for Phase 2 (2.7).
 *
 * Aggregates security/operational signals by role from existing tables only:
 *   - public.api_metrics (read-only): request volume, error rates, latency by role
 *   - public.alerts (incidents): incident counts, severity distribution by role
 *
 * Read-only queries; no writes, no mutations, no DB migrations.
 * All aggregates are bounded by time window and role allowlist.
 */

import { query } from "@/lib/postgres";

export type AnalyticsRole = "student" | "faculty" | "admin" | "sysadmin" | "principal" | "other";

const ALLOWED_ROLES: AnalyticsRole[] = ["student", "faculty", "admin", "sysadmin", "principal", "other"];

export interface RoleAnalytics {
  role: AnalyticsRole;
  window_minutes: number;
  request_count: number;
  error_count: number;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
  p99_latency_ms: number | null;
  denial_count: number;
  incident_count: number;
  s1_count: number;
  s2_count: number;
  s3_count: number;
  s4_count: number;
  top_paths: { path: string; count: number }[];
  first_seen: string | null;
  last_seen: string | null;
}

export interface RoleAnalyticsFilters {
  window_minutes?: number;
  roles?: AnalyticsRole[];
}

const DEFAULT_WINDOW_MINUTES = 60;

/**
 * Aggregate role-wise analytics over a time window.
 * Read-only against public.api_metrics and public.alerts.
 */
export async function getRoleAnalytics(filters: RoleAnalyticsFilters = {}): Promise<RoleAnalytics[]> {
  const windowMinutes = Math.min(Math.max(filters.window_minutes ?? DEFAULT_WINDOW_MINUTES, 5), 10080); // 5m..7d
  const roles = filters.roles?.length ? filters.roles : ALLOWED_ROLES;

  const [metricsRows, incidentRows] = await Promise.all([
    queryMetricsByRole(windowMinutes, roles),
    queryIncidentsByRole(windowMinutes, roles),
  ]);

  const incidentByRole = new Map<string, IncidentAgg>();
  for (const r of incidentRows) incidentByRole.set(r.role, r);

  return roles.map((role) => {
    const m = metricsRows.find((x) => x.role === role) ?? emptyMetrics(role, windowMinutes);
    const i = incidentByRole.get(role) ?? emptyIncidents(role);
    return {
      role,
      window_minutes: windowMinutes,
      request_count: m.request_count,
      error_count: m.error_count,
      p50_latency_ms: m.p50_latency_ms,
      p95_latency_ms: m.p95_latency_ms,
      p99_latency_ms: m.p99_latency_ms,
      denial_count: m.denial_count,
      incident_count: i.incident_count,
      s1_count: i.s1_count,
      s2_count: i.s2_count,
      s3_count: i.s3_count,
      s4_count: i.s4_count,
      top_paths: m.top_paths,
      first_seen: m.first_seen ?? i.first_seen ?? null,
      last_seen: m.last_seen ?? i.last_seen ?? null,
    };
  });
}

interface MetricsRow {
  role: string;
  request_count: number;
  error_count: number;
  p50_latency_ms: number | null;
  p95_latency_ms: number | null;
  p99_latency_ms: number | null;
  denial_count: number;
  top_paths: { path: string; count: number }[];
  first_seen: string | null;
  last_seen: string | null;
}

interface IncidentAgg {
  role: string;
  incident_count: number;
  s1_count: number;
  s2_count: number;
  s3_count: number;
  s4_count: number;
  first_seen: string | null;
  last_seen: string | null;
}

async function queryMetricsByRole(windowMinutes: number, roles: AnalyticsRole[]): Promise<MetricsRow[]> {
  const roleList = roles.join("','");
  const { rows } = await query<MetricsRow & { p50: unknown; p95: unknown; p99: unknown; top_paths_raw: unknown }>(
    `WITH m AS (
       SELECT
         COALESCE(role, 'other') AS role,
         COUNT(*) AS request_count,
         COUNT(*) FILTER (WHERE status_code >= 400) AS error_count,
         COUNT(*) FILTER (WHERE status_code = 403 OR status_code = 401) AS denial_count,
         PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY response_time) AS p50,
         PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY response_time) AS p95,
         PERCENTILE_CONT(0.99) WITHIN GROUP (ORDER BY response_time) AS p99,
         MIN(timestamp) AS first_seen,
         MAX(timestamp) AS last_seen
       FROM public.api_metrics
       WHERE timestamp > NOW() - INTERVAL '${windowMinutes} minutes'
         AND COALESCE(role, 'other') IN ('${roleList}')
       GROUP BY COALESCE(role, 'other')
     ),
     p AS (
       SELECT
         COALESCE(role, 'other') AS role,
         path,
         COUNT(*) AS path_count
       FROM public.api_metrics
       WHERE timestamp > NOW() - INTERVAL '${windowMinutes} minutes'
         AND COALESCE(role, 'other') IN ('${roleList}')
       GROUP BY COALESCE(role, 'other'), path
     ),
     top AS (
       SELECT role, path, path_count,
         ROW_NUMBER() OVER (PARTITION BY role ORDER BY path_count DESC) AS rn
       FROM p
     )
     SELECT
       m.role,
       m.request_count,
       m.error_count,
       m.p50::numeric AS p50_latency_ms,
       m.p95::numeric AS p95_latency_ms,
       m.p99::numeric AS p99_latency_ms,
       m.denial_count,
       COALESCE(jsonb_agg(jsonb_build_object('path', top.path, 'count', top.path_count)) FILTER (WHERE top.rn <= 5), '[]'::jsonb) AS top_paths_raw,
       m.first_seen,
       m.last_seen
     FROM m
     LEFT JOIN top ON top.role = m.role AND top.rn <= 5
     GROUP BY m.role, m.request_count, m.error_count, m.p50, m.p95, m.p99, m.denial_count, m.first_seen, m.last_seen
     ORDER BY m.role`,
    [],
  );

  return rows.map((r) => ({
    role: r.role,
    request_count: Number(r.request_count),
    error_count: Number(r.error_count),
    p50_latency_ms: r.p50_latency_ms == null ? null : Number(r.p50_latency_ms),
    p95_latency_ms: r.p95_latency_ms == null ? null : Number(r.p95_latency_ms),
    p99_latency_ms: r.p99_latency_ms == null ? null : Number(r.p99_latency_ms),
    denial_count: Number(r.denial_count),
    top_paths: (Array.isArray(r.top_paths_raw) ? r.top_paths_raw : []).map((x: any) => ({
      path: x.path,
      count: Number(x.count),
    })),
    first_seen: r.first_seen,
    last_seen: r.last_seen,
  }));
}

async function queryIncidentsByRole(windowMinutes: number, roles: AnalyticsRole[]): Promise<IncidentAgg[]> {
  const roleList = roles.join("','");
  // Incidents are keyed by category/resource_type (not role). We derive role
  // from evidence.affected_roles (first entry) or fall back to category.
  const { rows } = await query<IncidentAgg & { first_seen_raw: unknown; last_seen_raw: unknown }>(
    `SELECT
       COALESCE(
         (detail::jsonb->>'affected_roles')::jsonb->>0,
         resource_type,
         'other'
       ) AS role,
       COUNT(*) AS incident_count,
       COUNT(*) FILTER (WHERE severity = 'critical') AS s1_count,
       COUNT(*) FILTER (WHERE severity = 'high') AS s2_count,
       COUNT(*) FILTER (WHERE severity = 'medium') AS s3_count,
       COUNT(*) FILTER (WHERE severity = 'low') AS s4_count,
       MIN(timestamp) AS first_seen_raw,
       MAX(timestamp) AS last_seen_raw
     FROM public.alerts
     WHERE timestamp > NOW() - INTERVAL '${windowMinutes} minutes'
       AND COALESCE(
         (detail::jsonb->>'affected_roles')::jsonb->>0,
         resource_type,
         'other'
       ) IN ('${roleList}')
       AND detail IS NOT NULL
     GROUP BY role`,
    [],
  );

  return rows.map((r) => ({
    role: r.role,
    incident_count: Number(r.incident_count),
    s1_count: Number(r.s1_count),
    s2_count: Number(r.s2_count),
    s3_count: Number(r.s3_count),
    s4_count: Number(r.s4_count),
    first_seen: r.first_seen_raw == null ? null : String(r.first_seen_raw),
    last_seen: r.last_seen_raw == null ? null : String(r.last_seen_raw),
  }));
}

function emptyMetrics(role: AnalyticsRole, windowMinutes: number): MetricsRow {
  return {
    role,
    request_count: 0,
    error_count: 0,
    p50_latency_ms: null,
    p95_latency_ms: null,
    p99_latency_ms: null,
    denial_count: 0,
    top_paths: [],
    first_seen: null,
    last_seen: null,
  };
}

function emptyIncidents(role: AnalyticsRole): IncidentAgg {
  return {
    role,
    incident_count: 0,
    s1_count: 0,
    s2_count: 0,
    s3_count: 0,
    s4_count: 0,
    first_seen: null,
    last_seen: null,
  };
}
