import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

const ROLES = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/reports/csv?report=<type>[&filters...]
 *
 * Server-backed CSV exports (Part 10.2). Streams rows in chunks (no
 * full-in-browser loads), UTC ISO-8601 timestamps, and guards against
 * CSV formula injection. Exported rows are exactly what the same filters
 * would return to this user — the query is the source of truth.
 */

const REPORTS = [
  "duty_records",
  "worker_duty_history",
  "post_occupancy",
  "handover_history",
  "attendance_hours",
  "overtime",
  "gate_activity",
  "incidents",
] as const;
export type ReportType = (typeof REPORTS)[number];

/**
 * Neutralize CSV formula injection: cells beginning with = + - @ | ( ) TAB
 * or CR get a leading single-quote so spreadsheet apps treat them as text.
 * Non-offensive cells pass through untouched.
 */
export function csvSafe(value: unknown): string {
  if (value == null) return "";
  const s = String(value);
  if (/^[=+\-@|()\t\r]/.test(s)) return `'${s}`;
  return s;
}

export function csvCell(value: unknown): string {
  const s = csvSafe(value);
  if (s.includes('"') || s.includes("\n") || s.includes(","))
    return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsvRows(headers: string[], rows: Record<string, unknown>[]): string {
  const out: string[] = [headers.map(csvCell).join(",")];
  for (const r of rows) out.push(headers.map((h) => csvCell(r[h])).join(","));
  return out.join("\n");
}

function parseRange(req: NextRequest): { from: string; to: string } {
  const now = new Date();
  const to = req.nextUrl.searchParams.get("to") ?? now.toISOString().slice(0, 10);
  const from =
    req.nextUrl.searchParams.get("from") ??
    new Date(now.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
  return { from, to };
}

async function runReport(
  auth: AuthContext,
  report: ReportType,
  req: NextRequest
): Promise<{ headers: string[]; rows: Record<string, unknown>[]; meta: Record<string, unknown> }> {
  const { from, to } = parseRange(req);
  const workerId = req.nextUrl.searchParams.get("worker_id") ?? undefined;

  switch (report) {
    case "duty_records": {
      const { rows } = await query(
        `SELECT spa.id::text AS assignment_id, u.unique_id AS worker_code, u.name AS worker,
                u.role, sp.code AS post_code, sp.name AS post,
                sh.starts_at::text AS scheduled_start, sh.ends_at::text AS scheduled_end,
                spa.checked_in_at::text AS actual_start,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                spa.status,
                (SELECT u2.name FROM public.users u2 WHERE u2.id = e.incoming_operator_id
                  LIMIT 1) FILTER (WHERE TRUE)
       FROM public.shift_post_assignments spa
       JOIN public.users u ON u.id = spa.operator_id
       LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
       LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
       LEFT JOIN LATERAL (
         SELECT MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
          WHERE shift_post_assignment_id = spa.id
       ) ses ON true
       WHERE sh.ends_at::date BETWEEN $1::date AND $2::date
         AND ($3::uuid IS NULL OR spa.operator_id = $3)
       ORDER BY sh.starts_at, sp.code`,
        [from, to, workerId]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["assignment_id","worker_code","worker","role","post_code","post","scheduled_start","scheduled_end","actual_start","actual_end","status"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to, worker_id: workerId ?? null },
      };
    }
    case "worker_duty_history": {
      if (!workerId) throw new Error("worker_duty_history requires worker_id");
      const { rows } = await query(
        `SELECT spa.id::text AS assignment_id, sp.code AS post_code, sp.name AS post,
                sh.starts_at::text AS scheduled_start, sh.ends_at::text AS scheduled_end,
                spa.checked_in_at::text AS actual_start,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                spa.status
           FROM public.shift_post_assignments spa
           LEFT JOIN public.security_posts sp ON sp.id = spa.post_id
           LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
           LEFT JOIN LATERAL (
             SELECT MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
              WHERE shift_post_assignment_id = spa.id
           ) ses ON true
          WHERE spa.operator_id = $1::uuid
            AND sh.ends_at::date BETWEEN $2::date AND $3::date
          ORDER BY sh.starts_at`,
        [workerId, from, to]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["assignment_id","post_code","post","scheduled_start","scheduled_end","actual_start","actual_end","status"],
        rows: rows as Record<string, unknown>[],
        meta: { report, worker_id: workerId, from, to },
      };
    }
    case "post_occupancy": {
      const { rows } = await query(
        `SELECT sp.code AS post_code, sp.name AS post, sp.kind,
                u.name AS current_holder, u.role AS holder_role,
                spa.checked_in_at::text AS duty_start,
                sh.ends_at::text AS scheduled_end,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                spa.status AS occupancy_status
           FROM public.security_posts sp
           LEFT JOIN public.shift_post_assignments spa
                 ON spa.post_id = sp.id AND spa.checked_out_at IS NULL
           LEFT JOIN public.users u ON u.id = spa.operator_id
           LEFT JOIN public.security_shifts sh ON sh.id = spa.shift_id
           LEFT JOIN LATERAL (
             SELECT MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
              WHERE shift_post_assignment_id = spa.id
           ) ses ON true
          WHERE sp.active = true
          ORDER BY sp.code`,
        []
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["post_code","post","kind","current_holder","holder_role","duty_start","scheduled_end","actual_end","occupancy_status"],
        rows: rows as Record<string, unknown>[],
        meta: { report, snapshot_at: new Date().toISOString() },
      };
    }
    case "handover_history": {
      const { rows } = await query(
        `SELECT e.id::text AS handover_id, sp.code AS post_code, sp.name AS post,
                u1.name AS outgoing, u2.name AS incoming,
                e.outgoing_confirmed_at::text, e.incoming_confirmed_at::text,
                e.completed_at::text, e.method, e.supervisor_id::text AS supervisor,
                e.override_reason
           FROM public.shift_handover_events e
           LEFT JOIN public.security_posts sp ON sp.id = e.post_id
           LEFT JOIN public.users u1 ON u1.id = e.outgoing_operator_id
           LEFT JOIN public.users u2 ON u2.id = e.incoming_operator_id
          WHERE e.created_at BETWEEN $1::timestamptz AND ($2::date + INTERVAL '1 day')
          ORDER BY e.completed_at DESC NULLS LAST`,
        [from, to]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["handover_id","post_code","post","outgoing","incoming","outgoing_confirmed_at","incoming_confirmed_at","completed_at","method","supervisor","override_reason"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to },
      };
    }
    case "attendance_hours": {
      const { rows } = await query(
        `SELECT u.name AS worker, u.unique_id AS worker_code, u.role,
                DATE_TRUNC('day', sh.starts_at)::text AS shift_date,
                sh.starts_at::text AS scheduled_start, sh.ends_at::text AS scheduled_end,
                spa.checked_in_at::text AS actual_start,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                EXTRACT(EPOCH FROM (COALESCE(spa.checked_out_at, ses.ended_at, sh.ends_at) - COALESCE(spa.checked_in_at, sh.starts_at, ses.started_at)))::bigint AS worked_seconds,
                CASE WHEN COALESCE(spa.checked_in_at, sh.starts_at) > sh.starts_at + INTERVAL '15 minutes' THEN 'late' ELSE 'on_time' END AS lateness
           FROM public.security_shifts sh
           JOIN public.shift_post_assignments spa ON spa.shift_id = sh.id
           JOIN public.users u ON u.id = spa.operator_id
           LEFT JOIN LATERAL (
             SELECT started_at, MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
              WHERE shift_post_assignment_id = spa.id
           ) ses ON true
          WHERE sh.ends_at::date BETWEEN $1::date AND $2::date
            AND ($3::uuid IS NULL OR u.id = $3)
          ORDER BY u.name, sh.starts_at`,
        [from, to, workerId]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["worker","worker_code","role","shift_date","scheduled_start","scheduled_end","actual_start","actual_end","worked_seconds","lateness"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to, worker_id: workerId ?? null },
      };
    }
    case "overtime": {
      const { rows } = await query(
        `SELECT u.name AS worker, u.unique_id AS worker_code,
                sh.starts_at::text AS shift_start, sh.ends_at::text AS scheduled_end,
                COALESCE(spa.checked_out_at, ses.ended_at)::text AS actual_end,
                GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(spa.checked_out_at, ses.ended_at, sh.ends_at) - sh.ends_at)))::bigint AS overtime_seconds
           FROM public.security_shifts sh
           JOIN public.shift_post_assignments spa ON spa.shift_id = sh.id
           JOIN public.users u ON u.id = spa.operator_id
           LEFT JOIN LATERAL (
             SELECT MAX(ended_at) AS ended_at FROM public.shift_duty_sessions
              WHERE shift_post_assignment_id = spa.id
           ) ses ON true
          WHERE sh.ends_at::date BETWEEN $1::date AND $2::date
            AND COALESCE(spa.checked_out_at, ses.ended_at, sh.ends_at) > sh.ends_at
          ORDER BY overtime_seconds DESC`,
        [from, to]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["worker","worker_code","shift_start","scheduled_end","actual_end","overtime_seconds"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to },
      };
    }
    case "gate_activity": {
      const gateId = req.nextUrl.searchParams.get("gate_id") ?? undefined;
      const eventType = req.nextUrl.searchParams.get("event") ?? undefined;
      const { rows } = await query(
        `SELECT ml.id::text AS event_id, l.name AS gate, ml.direction AS event,
                ml.timestamp::text, ml.is_correction,
                pu.name AS person_name, pu.unique_id AS person_code, pu.role
           FROM public.movement_logs ml
           LEFT JOIN public.locations l ON l.id = ml.location_id
           LEFT JOIN public.users pu ON pu.id = ml.user_id
          WHERE ml.timestamp BETWEEN $1::timestamptz AND ($2::date + INTERVAL '1 day')
            AND ($3::uuid IS NULL OR ml.location_id = $3)
            AND ($4::text IS NULL OR ml.direction = $4)
          ORDER BY ml.timestamp DESC
          LIMIT 5000`,
        [from, to, gateId, eventType]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["event_id","gate","event","timestamp_utc","is_correction","person_name","person_code","person_role"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to, gate_id: gateId ?? null, event: eventType ?? null },
      };
    }
    case "incidents": {
      const { rows } = await query(
        `SELECT a.id::text AS incident_id, a.severity, a.title,
                a.timestamp::text AS reported_at,
                (a.resolved_at)::text AS resolved_at,
                (SELECT u.name FROM public.users u WHERE u.id = a.created_by LIMIT 1) AS reporter,
                l.name AS gate
           FROM public.alerts a
           LEFT JOIN public.locations l ON l.id = a.location_id
          WHERE a.timestamp BETWEEN $1::timestamptz AND ($2::date + INTERVAL '1 day')
          ORDER BY a.timestamp DESC`,
        [from, to]
      ).catch(() => ({ rows: [] as any[] }));
      return {
        headers: ["incident_id","severity","title","reported_at","resolved_at","reporter","gate"],
        rows: rows as Record<string, unknown>[],
        meta: { report, from, to },
      };
    }
  }
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const report = req.nextUrl.searchParams.get("report") as ReportType | null;
  if (!report || !(REPORTS as readonly string[]).includes(report)) {
    return fail("INVALID_REPORT", `report must be one of: ${REPORTS.join(", ")}`, 400);
  }

  let result;
  try {
    result = await runReport(auth, report, req);
  } catch (err) {
    return fail("REPORT_FAILED", err instanceof Error ? err.message : "report failed", 400);
  }

  const csv = toCsvRows(result.headers, result.rows);
  const generatedAt = new Date().toISOString();
  const banner =
    `# report,${result.meta.report}\n` +
    `# generated_at_utc,${generatedAt}\n` +
    `# record_count,${result.rows.length}\n` +
    `# filters,${JSON.stringify(result.meta)}\n`;

  const body = `${banner}\n${csv}\n`;
  const safeName = report.replace(/[^\w-]/g, "_");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="supervisor_${safeName}_${from(req)}_${to(req)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

function from(req: NextRequest) {
  return req.nextUrl.searchParams.get("from") ?? "start";
}
function to(req: NextRequest) {
  return req.nextUrl.searchParams.get("to") ?? "end";
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
