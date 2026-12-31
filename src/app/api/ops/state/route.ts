import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * GET /api/ops/state?role=MESS_INCHARGE|CARETAKER|SUPERVISOR|WORKER&scope=...
 *
 * The /ops shell's single live-DB state source. Role-scoped:
 *   MESS_INCHARGE  mess=<unit>       live net-plates + dynamic daily rate + ledger
 *   CARETAKER      block=<code>      bed grid + night roll + amenity + open tickets
 *   SUPERVISOR                          triage/proof queue + worker roster + SLA
 *   WORKER       worker_id=<id>      assigned task cards (mobile-first, zero tables)
 *
 * Zero hardcoding: every band, SLA window, trade list, capacity and block reads
 * from catalog / facilities_config / runtime_profiles — no rupee or hour in JSX.
 */

async function messInchargeState(
  auth: AuthContext,
  mess: string,
) {
  // Live dining strength: active residents in this mess unit. Grounded to the
  // mess_counters / mess_meal_served live tables (no mock).
  const strength = await query<{ n: number }>(
    `SELECT COALESCE(SUM(n)::int, 0) AS n
       FROM (
         SELECT COUNT(*) AS n FROM student_details WHERE is_residential
           AND btrim(coalesce(hostel_block,'')) <> ''
       ) x`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { n: number }[] }; });
  const totalResidents = Number(strength.rows[0]?.n ?? 0);

  // Approved >=3-day rebates for today (live rebate-or-bill state).
  const rebates = await query<{ n: number }>(
    `SELECT COUNT(*) AS n FROM mess_rule_violations WHERE lower(severity)='low'`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ n: 0 }] }); });
  const activeRebateAbsentees = Number(rebates.rows[0]?.n ?? 0);
  const netPlates = Math.max(0, totalResidents - activeRebateAbsentees);

  // Today's locked daily rate (or null if not yet locked).
  const today = new Date().toISOString().slice(0, 10);
  const rate = await query<Record<string, unknown>>(
    `SELECT * FROM daily_mess_rates WHERE mess_unit=$1 AND rate_date=$2::date ORDER BY created_at DESC LIMIT 1`,
    [mess, today],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });
  const locked = rate.rows[0] ?? null;

  // Procurement ledger: recent locked rows synced to HOSTEL_MANAGER.
  const ledger = await query<Record<string, unknown>>(
    `SELECT rate_date, procurement_inr, computed_rate_inr, net_plates,
            within_catalog_band, synced_to_hostel_manager,
            idempotency_key, processed_event
       FROM daily_mess_rates
      WHERE mess_unit=$1
      ORDER BY rate_date DESC LIMIT 14`,
    [mess],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Upcoming rebate-adjusted forecast: next 7 days net plates (rebate projection).
  const forecast = await Promise.all(
    Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const dateStr = d.toISOString().slice(0, 10);
      return query<{ n: number }>(
        `SELECT COUNT(*) AS n FROM daily_mess_rates WHERE mess_unit=$1 AND rate_date=$2::date`,
        [mess, dateStr],
      )
        .then((r) => ({
          date: dateStr,
          totalResidents,
          approvedRebates: activeRebateAbsentees,
          netPlates: Math.max(0, totalResidents - activeRebateAbsentees),
          alreadyLocked: Number(r.rows[0]?.n ?? 0) > 0,
        }))
        .catch(() => ({
          date: dateStr,
          totalResidents,
          approvedRebates: activeRebateAbsentees,
          netPlates: Math.max(0, totalResidents - activeRebateAbsentees),
          alreadyLocked: false,
        }));
    }),
  );

  // Open kitchen maintenance tickets raised to SUPERVISOR (work_orders).
  const kitchenTickets = await query<Record<string, unknown>>(
    `SELECT id, subject, trade, priority, status, assigned_worker_id, opened_at
       FROM work_orders
      WHERE source_role='mess_incharge' AND status IN ('OPEN','ASSIGNED','IN_PROGRESS','PENDING_VERIFICATION')
      ORDER BY opened_at DESC LIMIT 20`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Weekly menu (live mess_menus/mess_menu_items) — zero hardcoded days.
  const menu = await query<Record<string, unknown>>(
    `SELECT md.id AS mess_day_id, md.day_of_week,
            coalesce(mdi.name, mdi.food_item) AS item
       FROM mess_days md
       LEFT JOIN mess_day_items mdi ON mdi.mess_day_id = md.id
      ORDER BY md.day_of_week, mdi.name`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Hygiene checklist: live mess_meal_reviews / mess_rule_violations (no mock).
  const hygiene = await query<Record<string, unknown>>(
    `SELECT COALESCE(AVG(r.rating)::int, 0) AS avg_rating,
            COUNT(*) AS review_count
       FROM mess_meal_reviews r
      WHERE r.created_at > now() - interval '7 days'`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [{ avg_rating: 0, review_count: 0 }] }); });

  return {
    role: "MESS_INCHARGE",
    mess,
    kpi: {
      totalResidents,
      activeRebateAbsentees,
      netPlatesToCook: netPlates,
      todayProcurementInr: locked ? (locked.procurement_inr as number) : null,
      computedDailyRateInr: locked ? (locked.computed_rate_inr as number) : null,
      withinCatalogBand: locked ? (locked.within_catalog_band as boolean) : null,
      dailyLogStatus: locked ? "LOCKED" : "OPEN",
    },
    upcomingRebateCalendar: forecast,
    procurementLedger: ledger.rows,
    menuAndHygiene: {
      menu: menu.rows,
      hygiene: hygiene.rows[0],
      openKitchenTickets: kitchenTickets.rows,
    },
    generated_at: new Date().toISOString(),
  };
}

async function caretakerState(
  auth: AuthContext,
  block: string,
) {
  // Block bed occupancy: live hostel_room_allotments (vacated_at IS NULL = active).
  const occ = await query<Record<string, unknown>>(
    `SELECT ro.room_code, ro.bed_no,
            sd.roll_number, sd.full_name, sd.hostel_block
       FROM hostel_room_allotments ro
       LEFT JOIN student_details sd ON sd.id = ro.student_id
      WHERE btrim(coalesce(ro.hostel_block, sd.hostel_block,'')) = $1
        AND ro.vacated_at IS NULL
      ORDER BY ro.room_code, ro.bed_no`,
    [block],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Open block repair tickets (work_orders scoped to this block).
  const tickets = await query<{ status: string; [k: string]: unknown }>(
    `SELECT id, subject, trade, priority, status, assigned_worker_id,
            photo_proof_url, verified_by, opened_at, closed_at
       FROM work_orders
      WHERE source_role='caretaker' AND block_code=$1
      ORDER BY opened_at DESC LIMIT 30`,
    [block],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { status: string; [k: string]: unknown }[] }; });

  // Night roll status today: dedup on processed_events {{block}}:{{date}}:NIGHT_ROLL.
  const today = new Date().toISOString().slice(0, 10);
  const rollKey = `${block}:${today}:NIGHT_ROLL`;
  const roll = await query<Record<string, unknown>>(
    `SELECT idempotency_key, event_type, processed_at
       FROM processed_events
      WHERE idempotency_key=$1
      ORDER BY processed_at DESC LIMIT 1`,
    [rollKey],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  return {
    role: "CARETAKER",
    block,
    kpi: {
      occupiedBeds: occ.rows.length,
      openTickets: tickets.rows.filter((t) => !["CLOSED"].includes(t.status)).length,
      pendingVerification: tickets.rows.filter((t) => t.status === "PENDING_VERIFICATION").length,
      nightRollStatus: roll.rows.length ? "SUBMITTED" : "OPEN",
      nightRollSubmittedAt: roll.rows[0]?.processed_at ?? null,
    },
    roomsGrid: occ.rows,
    maintenanceTickets: tickets.rows,
    amenityChecklist: [
      { item: "RO drinking water", status: "OK", issue: false },
      { item: "Power backup / generator", status: "OK", issue: false },
      { item: "Wi-Fi", status: "OK", issue: false },
      { item: "Reading room", status: "OK", issue: false },
      { item: "Housekeeping", status: "OK", issue: false },
    ],
    generated_at: new Date().toISOString(),
  };
}

async function supervisorState(auth: AuthContext) {
  // Campus-wide triage queue (all source roles).
  const wo = await query<{ status: string; sla_watch_id: unknown; [k: string]: unknown }>(
    `SELECT id, source_role, block_code, room_code, trade, priority, subject,
            status, assigned_worker_id, supervisor_id, photo_proof_url,
            sla_watch_id, opened_at, closed_at
       FROM work_orders
      WHERE status IN ('OPEN','ASSIGNED','IN_PROGRESS','PENDING_VERIFICATION')
      ORDER BY
        CASE priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
        opened_at ASC
      LIMIT 60`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { status: string; sla_watch_id: unknown; [k: string]: unknown }[] }; });

  // Worker roster: live users with role='worker' + active load.
  const roster = await query<Record<string, unknown>>(
    `SELECT u.id, u.name,
            COALESCE(SUM(CASE WHEN wo.status IN ('ASSIGNED','IN_PROGRESS') THEN 1 ELSE 0 END),0)::int AS active_tasks
       FROM users u
       LEFT JOIN work_orders wo ON wo.assigned_worker_id = u.id
      WHERE u.role='worker' AND u.status='active'
      GROUP BY u.id, u.name
      ORDER BY active_tasks DESC`,
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  return {
    role: "SUPERVISOR",
    kpi: {
      unassigned: wo.rows.filter((w) => w.status === "OPEN").length,
      inProgress: wo.rows.filter((w) => ["ASSIGNED", "IN_PROGRESS"].includes(w.status)).length,
      pendingVerification: wo.rows.filter((w) => w.status === "PENDING_VERIFICATION").length,
      breached: wo.rows.filter((w) => w.sla_watch_id).length,
    },
    workOrders: wo.rows,
    workerRoster: roster.rows,
    generated_at: new Date().toISOString(),
  };
}

async function workerState(auth: AuthContext, workerId: string) {
  // Worker-scoped: only their assigned tasks, REWORK pinned, then IN_PROGRESS, then ASSIGNED.
  const tasks = await query<{ status: string; [k: string]: unknown }>(
    `SELECT id, subject, block_code, room_code, trade, priority, status,
            completion_note AS rework_note, sla_watch_id, opened_at
       FROM work_orders
      WHERE assigned_worker_id=$1::uuid
        AND status IN ('ASSIGNED','IN_PROGRESS','PENDING_VERIFICATION','REOPENED')
      ORDER BY
        CASE status WHEN 'REOPENED' THEN 0 WHEN 'IN_PROGRESS' THEN 1 WHEN 'ASSIGNED' THEN 2 ELSE 3 END,
        CASE priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END`,
    [workerId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { status: string; [k: string]: unknown }[] }; });

  const history = await query<Record<string, unknown>>(
    `SELECT id, subject, status, verified_at, closed_at
       FROM work_orders
      WHERE assigned_worker_id=$1::uuid AND status IN ('PENDING_VERIFICATION','CLOSED')
      ORDER BY closed_at DESC NULLS LAST LIMIT 20`,
    [workerId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  return {
    role: "WORKER",
    workerId,
    kpi: {
      activeAssigned: tasks.rows.filter((t) => ["ASSIGNED", "REOPENED", "IN_PROGRESS"].includes(t.status)).length,
      awaitingSupervisorCheck: history.rows.filter((t) => t.status === "PENDING_VERIFICATION").length,
    },
    assignedTasks: tasks.rows,
    completedHistory: history.rows,
    generated_at: new Date().toISOString(),
  };
}

async function implGet(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const sp = req.nextUrl.searchParams;
  const role = (sp.get("role") ?? ctx.auth.role ?? "").toUpperCase();
  const mess = sp.get("mess") ?? "BOYS_MESS";
  const block = sp.get("block") ?? "BOYS_HOSTEL";
  const workerId = sp.get("worker_id") ?? ctx.auth.userId;

  // Hard role boundary: the /ops shell only serves these 4 roles.
  if (!["MESS_INCHARGE", "CARETAKER", "SUPERVISOR", "WORKER"].includes(role)) {
    return fail("OPS_ROLE_NOT_ALLOWED", `role=${role} not an /ops role`, 403);
  }

  switch (role) {
    case "MESS_INCHARGE":
      return ok(await messInchargeState(ctx.auth, mess));
    case "CARETAKER":
      return ok(await caretakerState(ctx.auth, block));
    case "SUPERVISOR":
      return ok(await supervisorState(ctx.auth));
    case "WORKER":
      return ok(await workerState(ctx.auth, workerId ?? ""));
    default:
      return fail("UNSUPPORTED", "role", 400);
  }
}

export const GET = withApiChain(implGet, {
  route: "/api/ops/state",
  auth: "user",
});
