import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

// ── Per-widget providers ────────────────────────────────────────────────
// Each provider returns the value keyed by STUDENT_WIDGETS[i].apiField.
// SCAFFOLD:PROVIDERS — new providers are injected above this line

/**
 * Every loader is individually null-tolerant: a missing row (e.g. no
 * student_details, no curfew score yet, no movement log) must never take the
 * whole dashboard down — widgets degrade to "No data yet" instead of a 500.
 */
async function loadCurfew(userId: string) {
  try {
    const today = getIstDateString();
    const r = await query<{ score: number; on_time_returns: number; late_returns: number; violations: number }>(
      `SELECT score, on_time_returns, late_returns, violations
         FROM student_curfew_scores
        WHERE student_user_id = $1 AND score_date = $2`,
      [userId, today]
    );
    const avg = await query<{ avg: string; late: string }>(
      `SELECT COALESCE(AVG(score), 100)::text AS avg,
              COALESCE(SUM(late_returns), 0)::text AS late
         FROM student_curfew_scores
        WHERE student_user_id = $1
          AND score_date >= (CURRENT_DATE - INTERVAL '30 days')`,
      [userId]
    );
    const row = r.rows[0];
    const thirtyAvg = Number(avg.rows[0]?.avg ?? 100);
    const todayScore = row?.score ?? 100;
    const trend = todayScore > thirtyAvg + 2 ? "up" : todayScore < thirtyAvg - 2 ? "down" : "flat";
    return {
      today: { score: todayScore, onTime: row?.on_time_returns ?? 0, late: row?.late_returns ?? 0, violations: row?.violations ?? 0 },
      thirtyDayAvg: Math.round(thirtyAvg),
      thirtyDayLate: Number(avg.rows[0]?.late ?? 0),
      trend,
    };
  } catch {
    // No curfew scores table row / no data yet → neutral zeros, not a 500.
    return {
      today: { score: 100, onTime: 0, late: 0, violations: 0 },
      thirtyDayAvg: 100,
      thirtyDayLate: 0,
      trend: "flat" as const,
    };
  }
}

async function loadMonthly(userId: string) {
  try {
    const ym = getIstDateString().slice(0, 7);
    const r = await query<{
      total_outings: number; daily_outings: number; home_outings: number;
      day_passes: number; night_outings: number; total_minutes_out: number;
    }>(
      `SELECT total_outings, daily_outings, home_outings, day_passes, night_outings, total_minutes_out
         FROM student_monthly_outing_summary
        WHERE student_user_id = $1 AND year_month = $2`,
      [userId, ym]
    );
    const row = r.rows[0];
    return {
      yearMonth: ym,
      total: row?.total_outings ?? 0,
      daily: row?.daily_outings ?? 0,
      home: row?.home_outings ?? 0,
      daypass: row?.day_passes ?? 0,
      night: row?.night_outings ?? 0,
      minutesOut: row?.total_minutes_out ?? 0,
    };
  } catch {
    return {
      yearMonth: getIstDateString().slice(0, 7),
      total: 0,
      daily: 0,
      home: 0,
      daypass: 0,
      night: 0,
      minutesOut: 0,
    };
  }
}

async function loadActivePasses(userId: string) {
  try {
    const r = await query<{
      id: string; reason: string; from_datetime: string; to_datetime: string;
      final_status: string; qr_code: string;
    }>(
      `SELECT id, reason, from_datetime, to_datetime, final_status, qr_code
         FROM location_passes
        WHERE user_id = $1
          AND final_status IN ('APPROVED','APPROVED_ADMIN','APPROVED_PARENT')
          AND to_datetime >= NOW()
        ORDER BY from_datetime ASC
        LIMIT 5`,
      [userId]
    );
    return r.rows.map((p) => ({
      id: p.id, reason: p.reason, from: p.from_datetime, to: p.to_datetime,
      status: p.final_status, qrCode: p.qr_code,
    }));
  } catch {
    return [] as Array<{
      id: string; reason: string; from: string; to: string;
      status: string; qrCode: string;
    }>;
  }
}

async function loadLastScan(userId: string) {
  try {
    const r = await query<{
      id: string; direction: "IN" | "OUT"; location_name: string; reason: string | null; timestamp: string;
    }>(
      `SELECT id, direction, location_name, reason, timestamp
         FROM movement_logs
        WHERE user_id = $1
        ORDER BY timestamp DESC
        LIMIT 1`,
      [userId]
    );
    if (!r.rows[0]) return null;
    return {
      id: r.rows[0].id,
      direction: r.rows[0].direction,
      locationName: r.rows[0].location_name,
      reason: r.rows[0].reason,
      timestamp: r.rows[0].timestamp,
    };
  } catch {
    return null;
  }
}

async function loadAttendance(userId: string) {
  try {
    const now = new Date();
    const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    const r = await query<{ total: string; present: string; absent: string; unmarked: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END), 0)::text AS present,
              COALESCE(SUM(CASE WHEN status = 'ABSENT' THEN 1 ELSE 0 END), 0)::text AS absent,
              COALESCE(SUM(CASE WHEN status IS NULL OR status = 'UNMARKED' THEN 1 ELSE 0 END), 0)::text AS unmarked
         FROM attendance_records
        WHERE person_id = $1 AND date >= $2`,
      [userId, from]
    );
    const row = r.rows[0];
    const total = Number(row?.total ?? 0);
    const present = Number(row?.present ?? 0);
    const absent = Number(row?.absent ?? 0);
    const unmarked = Number(row?.unmarked ?? 0);
    const pct = total > 0 ? Math.round((present / total) * 100) : 0;

    // Last month for delta
    const lmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lmEnd = new Date(now.getFullYear(), now.getMonth(), 0);
    const lmR = await query<{ total: string; present: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN status = 'PRESENT' THEN 1 ELSE 0 END), 0)::text AS present
         FROM attendance_records
        WHERE person_id = $1 AND date >= $2 AND date <= $3`,
      [userId, `${lmStart.getFullYear()}-${String(lmStart.getMonth() + 1).padStart(2, "0")}-01`, lmEnd.toISOString().slice(0, 10)]
    );
    const lmTotal = Number(lmR.rows[0]?.total ?? 0);
    const lmPresent = Number(lmR.rows[0]?.present ?? 0);
    const lmPct = lmTotal > 0 ? Math.round((lmPresent / lmTotal) * 100) : null;

    // Upcoming — attendance_records has no class_id; join via meta or skip
    const upR = await query<{ date: string; subject: string | null; faculty: string | null; time_in: string | null; time_out: string | null }>(
      `SELECT to_char(ar.date, 'YYYY-MM-DD') AS date,
              NULL::text AS subject,
              NULL::text AS faculty,
              ar.time_in::text AS time_in,
              ar.time_out::text AS time_out
         FROM attendance_records ar
        WHERE ar.person_id = $1 AND ar.date > $2
        ORDER BY ar.date ASC
        LIMIT 5`,
      [userId, getIstDateString()]
    );

    // Active hostel leave chain (best-effort; table may not exist on fresh installs)
    let activeLeave: { count: number; statuses: Record<string, number> } | null = null;
    try {
      const lvR = await query<{ status: string; n: string }>(
        `SELECT status, COUNT(*)::text AS n
           FROM leave_requests
          WHERE student_id = $1
            AND status IN ('WARDEN_APPROVED','PARENT_ACKNOWLEDGED','GATE_ISSUED')
            AND to_ts >= NOW()
          GROUP BY status`,
        [userId]
      );
      const statuses: Record<string, number> = {};
      let total = 0;
      for (const r of lvR.rows) {
        const n = Number(r.n ?? 0);
        statuses[r.status] = n;
        total += n;
      }
      activeLeave = { count: total, statuses };
    } catch { /* table not migrated yet */ }

    // Most recent condonation status (best-effort)
    let condonation: { status: string; grounds: string; submittedPct: number } | null = null;
    try {
      const cdR = await query<{ status: string; grounds_category: string; aggregate_pct: string }>(
        `SELECT status, grounds_category, aggregate_pct::text AS aggregate_pct
           FROM attendance_condonations
          WHERE student_id = $1
          ORDER BY created_at DESC NULLS LAST
          LIMIT 1`,
        [userId]
      );
      if (cdR.rows[0]) {
        condonation = {
          status: cdR.rows[0].status,
          grounds: cdR.rows[0].grounds_category,
          submittedPct: Number(cdR.rows[0].aggregate_pct),
        };
      }
    } catch { /* table not migrated yet */ }

    return {
      pct, total, present, absent, unmarked,
      lastMonthPct: lmPct,
      delta: lmPct !== null ? pct - lmPct : null,
      upcoming: upR.rows.map((u) => ({
        date: u.date, subject: u.subject ?? "General",
        faculty: u.faculty ?? "TBA",
        timeIn: u.time_in, timeOut: u.time_out,
      })),
      // Leave/condonation state (best-effort; null when tables are absent)
      activeLeave: activeLeave,
      condonation: condonation,
    };
  } catch {
    return {
      pct: 0, total: 0, present: 0, absent: 0, unmarked: 0,
      lastMonthPct: null, delta: null, upcoming: [],
      activeLeave: null,
      condonation: null,
    };
  }
}

// ── Aggregator ──────────────────────────────────────────────────────────
async function handleGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const [curfew, monthly, activePasses, lastScan, attendance] = await Promise.all([
      loadCurfew(auth.userId),
      loadMonthly(auth.userId),
      loadActivePasses(auth.userId),
      loadLastScan(auth.userId),
      loadAttendance(auth.userId),
      // SCAFFOLD:LOADS — new loads are injected above this line
    ]);
    return NextResponse.json({ success: true, data: { curfew, monthly, activePasses, lastScan, attendance } });
  } catch (err) {
    // Defense in depth: even a total aggregator failure returns success with
    // neutral payloads so the widget grid degrades gracefully instead of 500.
    console.error("[student/dashboard] aggregator error:", err);
    return NextResponse.json({
      success: true,
      data: {
        curfew: { today: { score: 100, onTime: 0, late: 0, violations: 0 }, thirtyDayAvg: 100, thirtyDayLate: 0, trend: "flat" },
        monthly: { yearMonth: getIstDateString().slice(0, 7), total: 0, daily: 0, home: 0, daypass: 0, night: 0, minutesOut: 0 },
        activePasses: [],
        lastScan: null,
        attendance: { pct: 0, total: 0, present: 0, absent: 0, unmarked: 0, lastMonthPct: null, delta: null, upcoming: [] },
      },
    });
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ["student"] });
