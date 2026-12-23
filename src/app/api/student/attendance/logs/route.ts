/**
 * GET /api/student/attendance/logs
 *
 * Personal attendance evidence log — the immutable record the student can
 * inspect. One row per attendance_records entry for the caller, with
 * check-in/check-out timestamps, duration, RFID reader (device_serial),
 * event source (meta.source), verification (synced), and correction history
 * (attendance_disputes joined by date). Never exposes another student's data.
 *
 * Query params:
 *   from      — ISO date (default: 30 days ago)
 *   to        — ISO date (default: today)
 *   status    — present | absent | late | unmarked (optional)
 *   subject   — subject_code from meta (optional)
 *   page      — 1-based (default 1)
 *   pageSize  — 1..100 (default 25)
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

interface LogRow {
  id: string;
  date: string;
  status: string | null;
  time_in: string | null;
  time_out: string | null;
  device_serial: string | null;
  direction: string | null;
  synced: boolean | null;
  synced_at: string | null;
  meta: Record<string, unknown> | null;
  dispute_status: string | null;
  dispute_reason: string | null;
  created_at: string;
}

function isoDate(s: string | null, fallback: string): string {
  if (s && /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return fallback;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
  const from = isoDate(sp.get("from"), thirtyAgo);
  const to = isoDate(sp.get("to"), today);

  const statusFilter = (sp.get("status") ?? "").trim().toLowerCase();
  const subjectFilter = (sp.get("subject") ?? "").trim().toUpperCase();
  const page = Math.max(1, Number(sp.get("page") ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(sp.get("pageSize") ?? 25) || 25));
  const offset = (page - 1) * pageSize;

  const statusClause = statusFilter ? ` AND lower(COALESCE(ar.status, '')) = $3` : "";
  const subjectClause = subjectFilter ? ` AND UPPER(COALESCE(ar.meta->>'subject_code', '')) = $${statusFilter ? 4 : 3}` : "";

  // Count total matching
  const countParams: (string | number)[] = [auth.userId, from, to];
  if (statusFilter) countParams.push(statusFilter);
  if (subjectFilter) countParams.push(subjectFilter);
  const countR = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n
       FROM public.attendance_records ar
      WHERE ar.person_id = $1::uuid
        AND ar.date >= $2::date AND ar.date <= $3::date
        ${statusClause}
        ${subjectClause}`,
    countParams,
  );
  const total = Number(countR.rows[0]?.n ?? 0);

  // Page of rows, with latest dispute status joined by date
  const rowParams: (string | number)[] = [auth.userId, from, to];
  let idx = 4;
  if (statusFilter) { rowParams.push(statusFilter); idx += 1; }
  if (subjectFilter) { rowParams.push(subjectFilter); idx += 1; }
  rowParams.push(pageSize);
  const limitIdx = idx;
  rowParams.push(offset);
  const offsetIdx = idx + 1;

  const { rows } = await query<LogRow>(
    `SELECT ar.id::text AS id,
            to_char(ar.date, 'YYYY-MM-DD') AS date,
            ar.status,
            ar.time_in::text AS time_in,
            ar.time_out::text AS time_out,
            ar.device_serial,
            ar.direction,
            ar.synced,
            ar.synced_at::text AS synced_at,
            ar.meta,
            (SELECT d.status FROM public.attendance_disputes d
               WHERE d.person_id = ar.person_id AND d.date = ar.date
               ORDER BY d.created_at DESC LIMIT 1) AS dispute_status,
            (SELECT d.reason FROM public.attendance_disputes d
               WHERE d.person_id = ar.person_id AND d.date = ar.date
               ORDER BY d.created_at DESC LIMIT 1) AS dispute_reason,
            ar.created_at::text AS created_at
       FROM public.attendance_records ar
      WHERE ar.person_id = $1::uuid
        AND ar.date >= $2::date AND ar.date <= $3::date
        ${statusClause}
        ${subjectClause}
      ORDER BY ar.date DESC, ar.time_in DESC NULLS LAST
      LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    rowParams,
  );

  const logs = rows.map((r) => {
    const tin = r.time_in ? new Date(r.time_in) : null;
    const tout = r.time_out ? new Date(r.time_out) : null;
    const durationMinutes =
      tin && tout && tout.getTime() > tin.getTime()
        ? Math.round((tout.getTime() - tin.getTime()) / 60000)
        : null;
    return {
      id: r.id,
      date: r.date,
      status: r.status,
      timeIn: r.time_in,
      timeOut: r.time_out,
      durationMinutes,
      deviceSerial: r.device_serial,
      direction: r.direction,
      synced: !!r.synced,
      syncedAt: r.synced_at,
      subjectCode: (r.meta?.subject_code as string | null) ?? null,
      meta: r.meta,
      disputeStatus: r.dispute_status,
      disputeReason: r.dispute_reason,
      createdAt: r.created_at,
    };
  });

  return ok({
    range: { from, to },
    filters: { status: statusFilter || null, subject: subjectFilter || null },
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    logs,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/attendance/logs",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-attendance-logs", maxRequests: 60, windowMs: 60_000 },
});

export const dynamic = "force-dynamic";
