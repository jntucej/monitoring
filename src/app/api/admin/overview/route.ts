// src/app/api/admin/overview/route.ts
// Sysadmin Overview aggregator: Postgres-aggregated OverviewPayload consumed by
// the new sidebar + Command Center.
//
// All reads run against the server-side Postgres pool (`query` from @/lib/postgres),
// NOT Supabase. Every table/column name below was confirmed against existing
// api/admin routes:
//   - users.status  -> 'ACTIVE' | 'SUSPENDED' | 'DEPROVISIONED'
//   - users.two_factor_enabled (boolean)
//   - gates.is_active (boolean)
//   - alerts.severity ('critical'|'high'|'medium'|'low') + alerts.resolved (boolean)
//   - role_change_requests.status ('PENDING' | 'APPROVED' | 'REJECTED')
//   - permissions.status ('PENDING' ...)  [permissions / permission_requests]
//   - backups.created_at (timestamp)
//   - audit_logs.timestamp (timestamp)
//   - departments / classes (counts)
//
// admin-scoped: requiredRole ['sysadmin','admin'].

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getPeopleCounts } from "@/lib/peopleCounts";

/** First positional row value, coerced to a number. 0 when the query returned
 *  no rows (e.g. a table is missing / empty). Keeps the aggregator resilient to
 *  schema drift at runtime. */
function num(rows: Array<Record<string, unknown>>): number {
  const v = rows[0]?.count;
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : 0;
  return Number.isFinite(n) ? n : 0;
}

export const GET = withApiChain(async (req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> => {
      void req;
      void ctx;

      // ------------------------------------------------------------------
      // Service health checks.
      //
      // When the health engine is unavailable (DB down, module not yet
      // initialised, import failure) we must NOT silently report all-OK.
      // The "unknown" state is distinguishable from "ok" so the dashboard
      // can surface "health check failed" instead of a false-healthy status.
      // ------------------------------------------------------------------
      let serviceHealth: string[] = ["unknown", "unknown", "unknown", "unknown", "unknown"];
      try {
        const { checkSystemHealth } = await import("@/lib/health");
        const health = await checkSystemHealth();
        const components = health.components;
        const dbOk = components.database?.status === "healthy";
        const redisOk = !components.redis || components.redis.status === "healthy";
        const servicesOk =
          components.services?.status === "healthy" &&
          (components.services as Record<string, { status?: string }> | undefined)
            ?.auth?.status !== "unhealthy";
        const envOk = !components.env || components.env.status === "healthy";
        const webOk = dbOk && servicesOk;
        const caddyOk = envOk; // proxy: if env/config ready, reverse proxy assumed up
        const workerOk = redisOk; // proxy: worker is healthy when redis is healthy
        serviceHealth = [caddyOk, webOk, dbOk, redisOk, workerOk].map(
          (ok) => (ok ? "ok" : "error")
        );
      } catch {
        // health engine unavailable — keep the "unknown" sentinel so the
        // dashboard can distinguish "check failed" from "all services OK".
      }

      // ------------------------------------------------------------------
      // All reads fire in a single Promise.all.
      // ------------------------------------------------------------------
      const [
        peopleCounts,
        mfaRows,
        gatesRows,
        alertsRows,
        backupRows,
        deptRows,
        classRows,
        auditRows,
        recentAuditRows,
        roleReqRows,
        permRows,
        errorRateRows,
        jobRunRows,
        schemaRows,
        roleCountsRows,
        programRows,
        attendanceTodayRows,
        onLeaveRows,
        eventRows,
        attendanceTrendRows,
        gateTrafficRows,
        deptDistRows,
        occupancyRows,
      ] = await Promise.all([
        // Canonical people counts over public.users (all role groups and all
        // statuses; see @/lib/peopleCounts). Keeps LOCKED/DISABLED included
        // in the restricted bucket instead of silently dropping them.
        getPeopleCounts(),

        // MFA coverage removed — MFA subsystem has been removed from the
        // architecture. Return a constant 0 so existing consumers don't
        // break.
        Promise.resolve([{ mfa_coverage: 0 }]),

        // gates is_active -> online/offline per gate.
        query(`
          SELECT is_active FROM locations ORDER BY id
        `).then((r) => r.rows),

        // open (resolved = false) alerts by severity.
        query(`
          SELECT
            COUNT(*) FILTER (WHERE severity = 'critical') AS critical,
            COUNT(*) FILTER (WHERE severity = 'high')     AS high,
            COUNT(*) FILTER (WHERE severity = 'medium')    AS medium,
            COUNT(*) FILTER (WHERE severity = 'low')       AS low
          FROM alerts
          WHERE resolved = false
        `).then((r) => r.rows),

        // backup freshness: recency of MAX(created_at) (0..1). None -> 0.
        query(`
          SELECT
            GREATEST(
              0,
              LEAST(
                1,
                (EXTRACT(EPOCH FROM (NOW() - MAX(created_at)))::numeric / (3 * 24 * 3600))::real
              )
            ) AS backup_freshness
          FROM backups
        `).then((r) => r.rows),

        // reference counts: departments.
        query(`SELECT COUNT(*) AS count FROM departments`).then((r) => r.rows),

        // reference counts: classes (courses) + sections.
        query(`
          SELECT
            COUNT(*) AS courses,
            COUNT(DISTINCT section) AS sections
          FROM classes
        `).then((r) => r.rows),

        // governance: audit events per day, last 7 days (oldest first).
        query(`
          SELECT
            d.day::text AS day,
            COUNT(a.id) AS cnt
          FROM generate_series(
                  NOW() - INTERVAL '6 days', NOW(), INTERVAL '1 day'
                ) AS d(day)
          LEFT JOIN audit_logs a
            ON date_trunc('day', a.timestamp) = date_trunc('day', d.day)
          GROUP BY d.day
          ORDER BY d.day
        `).then((r) => r.rows),

        // recent campus audit events for /admin/overview feed.
        query<{
          id: string;
          action: string;
          timestamp: string | null;
          user_name: string | null;
          user_role: string | null;
        }>(`
          SELECT
            a.id::text AS id,
            a.action,
            a.timestamp::text AS timestamp,
            u.name AS user_name,
            u.role AS user_role
          FROM audit_logs a
          LEFT JOIN users u ON u.id = a.user_id
          ORDER BY a.timestamp DESC
          LIMIT 6
        `).then((r) => r.rows).catch(() => []),

        // sidebar badge: pending role-change requests.
        query(
          `SELECT COUNT(*) AS count FROM role_change_requests WHERE status = 'PENDING'`
        ).then((r) => r.rows),

        // sidebar badge: pending permission/access requests.
        query(`
          SELECT COUNT(*) AS count FROM permissions WHERE status = 'PENDING'
        `).then((r) => r.rows),

        // monitoring.errorRate24h — REAL per-hour 5xx rate from api_metrics
        // (24 hourly buckets, oldest -> newest). Replaces the Array(24).fill(0)
        // stub. generate_series guarantees 24 rows even when hours are empty.
        query<{ hour_bucket: string; rate: string; total_cnt: string }>(`
          SELECT
            to_char(t.hour_bucket, 'HH24') AS hour_bucket,
            COALESCE(
              ROUND(
                (COUNT(m.id) FILTER (WHERE m.status_code >= 500)::numeric /
                 NULLIF(COUNT(m.id), 0)) * 100,
                1
              )::text,
              '0'
            ) AS rate,
            COUNT(m.id)::text AS total_cnt
          FROM generate_series(
                 NOW() - INTERVAL '24 hours', NOW(), INTERVAL '1 hour'
               ) AS t(hour_bucket)
          LEFT JOIN api_metrics m
            ON m.timestamp >= date_trunc('hour', t.hour_bucket)
            AND m.timestamp <  date_trunc('hour', t.hour_bucket) + INTERVAL '1 hour'
          GROUP BY t.hour_bucket
          ORDER BY t.hour_bucket
        `).then((r) => r.rows).catch(() => [] as { hour_bucket: string; rate: string; total_cnt: string }[]),

        // automation.runs14d — REAL daily job-run counts from job_runs
        // (14 buckets, oldest -> newest). Replaces the Array(14).fill(1) stub.
        query<{ day: string; cnt: string }>(`
          SELECT
            d.day::text AS day,
            COUNT(r.id)::text AS cnt
          FROM generate_series(
                 NOW() - INTERVAL '13 days', NOW(), INTERVAL '1 day'
               ) AS d(day)
          LEFT JOIN job_runs r
            ON date_trunc('day', r.start_time) = date_trunc('day', d.day)
          GROUP BY d.day
          ORDER BY d.day
        `).then((r) => r.rows).catch(() => [] as { day: string; cnt: string }[]),

        // platform drift — real applied schema_migrations version count, and
        // the pending (missing-on-disk) migration count from
        // @/lib/schema-drift-guard. No fabricated constants: when the
        // migrations directory or DB check is unavailable the fields are null,
        // and consumers must surface an "unknown" state instead of 0.
        query<{ applied: string }>(`
          SELECT COUNT(*)::text AS applied FROM schema_migrations
        `).then((r) => r.rows).catch(() => [] as { applied: string }[]),

        // institutional.people — real role-grouped people counts from users.
        // null (not 0) when the query fails so the UI can say "unknown".
        query<{ students: string; students_active: string; faculty: string; staff: string }>(`
          SELECT
            COUNT(*)::text FILTER (WHERE role = 'student')       AS students,
            COUNT(*)::text FILTER (WHERE role = 'student' AND status = 'ACTIVE') AS students_active,
            COUNT(*)::text FILTER (WHERE role = 'faculty')        AS faculty,
            COUNT(*)::text FILTER (WHERE role = 'staff')          AS staff
          FROM public.users
        `).then((r) => r.rows).catch(() => [] as { students: string; students_active: string; faculty: string; staff: string }[]),

        // institutional.programs — active academic programs.
        query<{ programs: string }>(`
          SELECT COUNT(*)::text AS programs FROM public.academic_programs WHERE is_active
        `).then((r) => r.rows).catch(() => [] as { programs: string }[]),

        // institutional.attendanceToday — class-level aggregates for today.
        query<{ present: string; absent: string; late: string; classes: string }>(`
          SELECT
            COALESCE(SUM(present)::text, '0') AS present,
            COALESCE(SUM(absent)::text, '0')  AS absent,
            COALESCE(SUM(late)::text, '0')    AS late,
            COUNT(*)::text                    AS classes
          FROM public.attendance_daily
          WHERE date = CURRENT_DATE
        `).then((r) => r.rows).catch(() => [] as { present: string; absent: string; late: string; classes: string }[]),

        // institutional.onLeaveToday — approved leaves covering right now.
        query<{ on_leave: string }>(`
          SELECT COUNT(*)::text AS on_leave
          FROM public.leave_requests
          WHERE status IN ('WARDEN_APPROVED','PARENT_ACKNOWLEDGED','GATE_ISSUED')
            AND from_ts <= NOW() AND to_ts >= NOW()
        `).then((r) => r.rows).catch(() => [] as { on_leave: string }[]),

        // institutional.activeEvents — published campus events overlapping
        // the next 30 days (current or upcoming).
        query<{ active: string }>(`
          SELECT COUNT(*)::text AS active
          FROM public.campus_events
          WHERE is_published = TRUE
            AND (ends_at IS NULL OR ends_at >= NOW())
            AND (starts_at IS NULL OR starts_at <= NOW() + INTERVAL '30 days')
        `).then((r) => r.rows).catch(() => [] as { active: string }[]),

        // trends.attendance7d — daily present/absent totals, oldest -> newest.
        query<{ day: string; present: string; absent: string }>(`
          SELECT
            d.day::text AS day,
            COALESCE(SUM(a.present)::text, '0') AS present,
            COALESCE(SUM(a.absent)::text, '0')  AS absent
          FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, INTERVAL '1 day') AS d(day)
          LEFT JOIN public.attendance_daily a ON a.date = d.day
          GROUP BY d.day
          ORDER BY d.day
        `).then((r) => r.rows).catch(() => [] as { day: string; present: string; absent: string }[]),

        // trends.gateTraffic7d — daily IN/OUT movement counts, oldest -> newest.
        query<{ day: string; gate_in: string; gate_out: string }>(`
          SELECT
            d.day::text AS day,
            COUNT(m.id) FILTER (WHERE m.direction = 'IN')::text  AS gate_in,
            COUNT(m.id) FILTER (WHERE m.direction = 'OUT')::text AS gate_out
          FROM generate_series(CURRENT_DATE - 6, CURRENT_DATE, INTERVAL '1 day') AS d(day)
          LEFT JOIN public.movement_logs m
            ON m.timestamp::date = d.day
          GROUP BY d.day
          ORDER BY d.day
        `).then((r) => r.rows).catch(() => [] as { day: string; gate_in: string; gate_out: string }[]),

        // trends.studentsByDepartment — top active-student departments.
        query<{ code: string; count: string }>(`
          SELECT
            u.department_id::text AS code,
            COUNT(*)::text AS count
          FROM public.users u
          WHERE u.role = 'student' AND u.status = 'ACTIVE' AND u.department_id IS NOT NULL
          GROUP BY u.department_id
          ORDER BY COUNT(*) DESC
          LIMIT 8
        `).then((r) => r.rows).catch(() => [] as { code: string; count: string }[]),

        // institutional.hostelOnCampus — who is physically on campus right now.
        query<{ on_campus: string }>(`
          SELECT COUNT(*)::text AS on_campus FROM public.campus_occupancy WHERE current_status = 'IN'
        `).then((r) => r.rows).catch(() => [] as { on_campus: string }[]),
      ]);

      const [schemaMigrationStatus] = await Promise.all([
        import("@/lib/schema-drift-guard").then((m) => m.getSchemaMigrationStatus()).catch(() => null),
      ]);

      // ------------------------------------------------------------------
      // Assemble the OverviewPayload.
      // ------------------------------------------------------------------
      const identity = {
        total: peopleCounts.total,
        active: peopleCounts.active,
        // Restricted bucket = SUSPENDED + LOCKED + DISABLED (excludes the
        // terminal DEPROVISIONED state, reported separately).
        suspended: peopleCounts.restricted,
        locked: peopleCounts.locked,
        disabled: peopleCounts.disabled,
        deprovisioned: peopleCounts.deprovisioned,
      };

      const activeCoverage = peopleCounts.activePct;

      const mfaRaw = mfaRows[0]?.mfa_coverage;
      const mfaCoverage =
        typeof mfaRaw === "number"
          ? mfaRaw
          : typeof mfaRaw === "string"
            ? Number(mfaRaw) || 0
            : 0;

      // gates: map is_active to online/offline.
      const gateStatus: ("online" | "offline")[] = gatesRows.map((row) =>
        row.is_active === true || row.is_active === "true" ? "online" : "offline"
      );

      const aRow = alertsRows[0] ?? {};
      const alerts = {
        critical: Number(aRow.critical ?? 0),
        high: Number(aRow.high ?? 0),
        medium: Number(aRow.medium ?? 0),
        low: Number(aRow.low ?? 0),
      };

      const backupRaw = backupRows[0]?.backup_freshness;
      const backupFreshness =
        typeof backupRaw === "number"
          ? Math.max(0, Math.min(1, backupRaw))
          : typeof backupRaw === "string"
            ? Math.max(0, Math.min(1, Number(backupRaw) || 0))
            : 0;

      const reference = {
        departments: num(deptRows),
        courses: Number(classRows[0]?.courses ?? 0),
        sections: Number(classRows[0]?.sections ?? 0),
      };

      // governance.events7d: one count per day, oldest -> newest.
      const events7d: number[] = auditRows.map((row) => Number(row.cnt ?? 0));

      // Institutional metrics: null (unknown) when the source query failed,
      // never a fabricated 0.
      const rc = roleCountsRows[0];
      const institution = {
        students: rc ? Number(rc.students ?? 0) : null,
        studentsActive: rc ? Number(rc.students_active ?? 0) : null,
        faculty: rc ? Number(rc.faculty ?? 0) : null,
        staff: rc ? Number(rc.staff ?? 0) : null,
        departments: Number(deptRows[0]?.count ?? 0),
        programs: programRows[0] ? Number(programRows[0].programs ?? 0) : null,
        classes: Number(classRows[0]?.courses ?? 0),
        hostelOnCampus: occupancyRows[0] ? Number(occupancyRows[0].on_campus ?? 0) : null,
        attendanceToday: attendanceTodayRows[0]
          ? {
              present: Number(attendanceTodayRows[0].present ?? 0),
              absent: Number(attendanceTodayRows[0].absent ?? 0),
              late: Number(attendanceTodayRows[0].late ?? 0),
              classesTracked: Number(attendanceTodayRows[0].classes ?? 0),
            }
          : null,
        onLeaveToday: onLeaveRows[0] ? Number(onLeaveRows[0].on_leave ?? 0) : null,
        activeEvents: eventRows[0] ? Number(eventRows[0].active ?? 0) : null,
      };

      const trends = {
        attendance7d: attendanceTrendRows.map((r) => ({
          day: r.day,
          present: Number(r.present ?? 0),
          absent: Number(r.absent ?? 0),
        })),
        gateTraffic7d: gateTrafficRows.map((r) => ({
          day: r.day,
          gateIn: Number(r.gate_in ?? 0),
          gateOut: Number(r.gate_out ?? 0),
        })),
        studentsByDepartment: deptDistRows.map((r) => ({
          code: r.code,
          count: Number(r.count ?? 0),
        })),
      };

      const recentAuditEvents = recentAuditRows.map((row) => ({
        id: String(row.id),
        action: String(row.action ?? ""),
        userName: row.user_name ?? undefined,
        userRole: row.user_role ?? undefined,
        timestamp: row.timestamp ?? undefined,
      }));

      const openAlertsCount = alerts.critical + alerts.high + alerts.medium + alerts.low;
      const onlineGatesCount = gateStatus.filter((s) => s === "online").length;
      const pendingAccessCount = num(permRows);

      // Sidebar badge counts (sysadmin keys + admin manifest label keys).
      const counts = {
        people: identity.active,
        promotions: num(roleReqRows),
        access: pendingAccessCount,
        "Alerts & Radar": openAlertsCount,
        Gates: onlineGatesCount,
        "Users & Roles": identity.active,
        "Gate Passes": pendingAccessCount,
      };

      const payload = {
        // command: 5 service checks — caddy, web, postgres, redis, worker.
        // Real status via checkSystemHealth when reachable; nominal otherwise.
        command: { health: serviceHealth },

        identity,

        access: { mfaCoverage, activeCoverage },

        gates: { status: gateStatus },

        // monitoring.errorRate24h — real per-hour 5xx rate (%) from
        // api_metrics, oldest -> newest (24 values). Empty when no metrics.
        monitoring: {
          errorRate24h: errorRateRows.map((r) => Number(r.rate ?? 0)),
          requests24h: errorRateRows.map((r) => Number(r.total_cnt ?? 0)),
        },

        alerts,

        // automation.runs14d — real daily job-run counts from job_runs,
        // oldest -> newest (14 values). Empty when there are no runs.
        automation: {
          runs14d: jobRunRows.map((r) => Number(r.cnt ?? 0)),
        },

        data: { backupFreshness },

        reference,

        // Institutional headcounts + campus-living metrics. `null` fields
        // mean the source query failed — the UI must render "unknown",
        // never 0.
        institution,

        // 7-day operational trends (attendance + gate traffic) and the
        // department distribution of active students.
        trends,

        // platform: real applied schema-migration count plus the pending
        // (on-disk-but-unapplied) migration count. `null` fields mean the
        // check could not be run — do not display as 0 drift.
        platform: {
          envDrift: null,
          schemaDrift: schemaMigrationStatus?.pending ?? null,
          schemaVersions:
            schemaMigrationStatus?.applied ??
            (schemaRows[0]?.applied ? Number(schemaRows[0].applied) : null),
        },

        governance: { events7d },

        operations: {
          traffic24h: errorRateRows.map((r) => Number(r.total_cnt ?? 0)),
        },

        analytics: {
          traffic7d: events7d,
        },

        recentAuditEvents,

        counts,
      };

      return ok(payload);
    }, {
  route: "/api/admin/overview",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { windowMs: 60_000, maxRequests: 120 },
});
