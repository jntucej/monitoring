// src/app/api/duty-schedule/route.ts
//
// GET  — read the duty schedule. Role-scoped:
//        admin/sysadmin = all blocks + caretakers.
//        caretaker/deputy_warden/hostel_manager = only their assigned block.
//        Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD&building=CODE
//
// POST — write the duty schedule (admin/sysadmin only), or mark own
//        instances completed/missed (caretaker on their block).
//        body: { kind: "shift" | "instance" | "publish" | "swap" | "complete", ... }

import { NextRequest } from "next/server";
import { withAuthorization, type AuthContext } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { logAuditEvent } from "@/lib/audit";
import { publishNotification } from "@/lib/notifications/bus";
import type { Role } from "@/lib/roles";

const READ_ROLES: Role[] = ["admin", "sysadmin", "caretaker", "deputy_warden", "hostel_manager", "principal", "vice_principal"];
const WRITE_ROLES: Role[] = ["admin", "sysadmin"];

function isAdmin(auth: AuthContext): boolean {
  return WRITE_ROLES.includes(auth.role);
}

async function userNameOf(userId: string): Promise<string> {
  try {
    const { rows } = await query<{ name: string }>(
      `SELECT name FROM public.users WHERE id = $1 LIMIT 1`,
      [userId],
    );
    return rows[0]?.name ?? userId;
  } catch {
    return userId;
  }
}

async function notifyDutyUser(
  userId: string,
  title: string,
  message: string,
  auth: AuthContext,
): Promise<void> {
  try {
    await publishNotification({
      eventType: "duty.schedule.changed",
      scope: `user:${userId}`,
      payload: { userId },
      channels: ["in_app"],
      title,
      message,
      actorRole: auth.role,
      actorId: auth.userId,
    });
  } catch (e) {
    console.error("[duty] notify failed", userId, e instanceof Error ? e.message : e);
  }
}

/**
 * Resolve the caller's building scope. Returns null for admin (no scope),
 * or the building code for a scoped role.
 */
async function callerBuilding(auth: AuthContext): Promise<string | null> {
  if (isAdmin(auth)) return null; // admin sees everything
  const { rows } = await query<{ assigned_hostel: string | null }>(
    `SELECT assigned_hostel FROM users WHERE id = $1`,
    [auth.userId],
  );
  return rows[0]?.assigned_hostel ?? null;
}

// ── GET ─────────────────────────────────────────────────────────────────────
async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const buildingScope = await callerBuilding(auth);
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");
  const buildingFilter = req.nextUrl.searchParams.get("building");

  const where: string[] = [];
  const params: unknown[] = [];
  const addParam = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  if (buildingScope) {
    where.push(`b.code = ${addParam(buildingScope)}`);
  } else if (buildingFilter) {
    where.push(`b.code = ${addParam(buildingFilter)}`);
  }

  const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  // 1) Recurring duty patterns (duty_shifts)
  const { rows: shiftRows } = await query<{
    id: string;
    user_id: string;
    user_name: string;
    building_code: string;
    building_name: string;
    weekday: number;
    shift_type: string;
    start_time: string;
    end_time: string;
    enabled: boolean;
    notes: string | null;
  }>(
    `SELECT s.id, s.user_id, u.name AS user_name,
            b.code AS building_code, b.name AS building_name,
            s.weekday, s.shift_type,
            s.start_time::text AS start_time, s.end_time::text AS end_time,
            s.enabled, s.notes
       FROM public.duty_shifts s
       JOIN users u ON u.id = s.user_id
       JOIN hostel_buildings b ON b.id = s.building_id
      ${whereClause}
      ORDER BY b.code, u.name, s.weekday ASC, s.shift_type`,
    params,
  );

  // 2) Dated instances (duty_instances) for a range
  const instanceParams = [...params];
  const rangeWhere = where.slice();
  if (from) {
    instanceParams.push(from);
    rangeWhere.push(`di.shift_date >= $${instanceParams.length}`);
  }
  if (to) {
    instanceParams.push(to);
    rangeWhere.push(`di.shift_date <= $${instanceParams.length}`);
  }
  const rangeClause = rangeWhere.length ? `WHERE ${rangeWhere.join(" AND ")}` : "";
  const { rows: instanceRows } = await query(
    `SELECT di.id, di.shift_id, di.user_id, di.building_id,
            u.name AS user_name,
            b.code AS building_code, b.name AS building_name,
            di.shift_date::text AS shift_date, di.shift_type,
            di.starts_at::text AS starts_at, di.ends_at::text AS ends_at,
            di.status, di.duty_hours, di.swapped_from::text AS swapped_from,
            di.checked_in_at::text AS checked_in_at, di.checked_out_at::text AS checked_out_at
       FROM public.duty_instances di
       JOIN users u ON u.id = di.user_id
       JOIN hostel_buildings b ON b.id = di.building_id
      ${rangeClause}
      ORDER BY di.shift_date ASC, di.starts_at ASC`,
    instanceParams,
  );

  // 3) Stats: hours on duty, per-weekday, per-caretaker, coverage gaps
  let stats: unknown = null;
  if (from && to) {
    const { rows: hoursRows } = await query<{ user_id: string; user_name: string; total_hours: number }>(
      `SELECT di.user_id, u.name AS user_name,
              COALESCE(SUM(di.duty_hours), 0)::numeric(8,2) AS total_hours
         FROM public.duty_instances di
         JOIN users u ON u.id = di.user_id
        WHERE di.shift_date BETWEEN $1 AND $2
          AND di.status IN ('completed','in_progress','scheduled')
        GROUP BY di.user_id, u.name
        ORDER BY total_hours DESC`,
      [from, to],
    );

    const { rows: weekdayRows } = await query<{ weekday: number; total_hours: number }>(
      `SELECT EXTRACT(ISODOW FROM di.shift_date)::int - 1 AS weekday,
              COALESCE(SUM(di.duty_hours), 0)::numeric(8,2) AS total_hours
         FROM public.duty_instances di
        WHERE di.shift_date BETWEEN $1 AND $2
        GROUP BY weekday
        ORDER BY weekday`,
      [from, to],
    );

    const { rows: coverageRows } = await query<{ building_code: string; shift_date: string; assigned: number }>(
      `SELECT b.code AS building_code, di.shift_date::text AS shift_date,
              COUNT(DISTINCT di.id)::int AS assigned
         FROM hostel_buildings b
         LEFT JOIN public.duty_instances di
           ON di.building_id = b.id
          AND di.shift_date BETWEEN $1 AND $2
        WHERE (di.status IS NOT NULL AND di.status != 'missed')
        GROUP BY b.code, di.shift_date
        ORDER BY di.shift_date ASC, b.code
        LIMIT 500`,
      [from, to],
    );

    // Also: buildings with NO one at all on a day (coverage gaps)
    const { rows: gapRows } = await query<{ building_code: string; shift_date: string }>(
      `SELECT b.code AS building_code, d::text AS shift_date
         FROM generate_series($1::date, $2::date, '1 day') d
         CROSS JOIN hostel_buildings b
        WHERE NOT EXISTS (
          SELECT 1 FROM public.duty_instances di
          WHERE di.building_id = b.id
            AND di.shift_date = d
            AND di.status != 'missed'
        )
        ORDER BY d ASC, b.code`,
      [from, to],
    );

    stats = {
      hours_by_caretaker: hoursRows,
      hours_by_weekday: weekdayRows,
      coverage_gaps: gapRows,
      total_hours: hoursRows.reduce((s, r) => s + Number(r.total_hours), 0),
    };
  }

  return ok({
    building_scope: buildingScope,
    recurring: shiftRows,
    instances: instanceRows,
    stats,
  });
}

// ── POST ────────────────────────────────────────────────────────────────────
async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("BAD_INPUT", "Invalid JSON body");
  }
  const kind = body.kind as string;

  // Caretaker / warden roles may only do "complete" / "checkin" / "checkout".
  if (!isAdmin(auth) && kind !== "complete" && kind !== "checkin" && kind !== "checkout") {
    return fail("FORBIDDEN", "Only admin/sysadmin can create, publish, or swap duty", 403);
  }

  if (kind === "shift") {
    // Create or update a recurring duty pattern.
    const userId = body.user_id as string;
    const buildingCode = body.building_code as string;
    const weekday = body.weekday as number;
    if (!userId || !buildingCode || weekday == null) {
      return fail("BAD_INPUT", "user_id, building_code, weekday required");
    }
    const { rows: bRows } = await query<{ id: string }>(
      `SELECT id FROM hostel_buildings WHERE code = $1`,
      [buildingCode],
    );
    if (!bRows[0]) return fail("NOT_FOUND", `Building ${buildingCode} not found`, 404);

    const shiftType = (body.shift_type as string) ?? "full";
    const startTime = (body.start_time as string) ?? "08:00:00";
    const endTime = (body.end_time as string) ?? "16:00:00";
    const enabled = body.enabled === false ? false : true;
    const notes = (body.notes as string) ?? null;

    if (body.id) {
      await query(
        `UPDATE public.duty_shifts
            SET shift_type = $2, start_time = $3, end_time = $4,
                enabled = $5, notes = $6, updated_at = NOW()
          WHERE id = $1`,
        [body.id as string, shiftType, startTime, endTime, enabled, notes],
      );
      await logAuditEvent({
        action: "DUTY_SHIFT_UPDATED",
        userId: auth.userId,
        userName: await userNameOf(auth.userId),
        userRole: auth.role,
        details: { shiftId: body.id, userId, buildingCode, weekday, shiftType, startTime, endTime, enabled },
      });
    } else {
      await query(
        `INSERT INTO public.duty_shifts (user_id, building_id, weekday, shift_type, start_time, end_time, enabled, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [userId, bRows[0].id, weekday, shiftType, startTime, endTime, enabled, notes],
      );
      await logAuditEvent({
        action: "DUTY_SHIFT_CREATED",
        userId: auth.userId,
        userName: await userNameOf(auth.userId),
        userRole: auth.role,
        details: { userId, buildingCode, weekday, shiftType },
      });
    }
    return ok({ created: !body.id, userId, buildingCode, weekday });
  }

  if (kind === "instance") {
    // One-off / override shift for a specific date.
    const userId = body.user_id as string;
    const buildingCode = body.building_code as string;
    const shiftDate = body.shift_date as string;
    if (!userId || !buildingCode || !shiftDate) {
      return fail("BAD_INPUT", "user_id, building_code, shift_date required");
    }
    const shiftType = (body.shift_type as string) ?? "full";
    const startsAt = body.starts_at as string;
    const endsAt = body.ends_at as string;
    if (!startsAt || !endsAt) {
      return fail("BAD_INPUT", "starts_at and ends_at required (TIMESTAMPTZ strings)");
    }
    const { rows: bRows } = await query<{ id: string }>(
      `SELECT id FROM hostel_buildings WHERE code = $1`,
      [buildingCode],
    );
    if (!bRows[0]) return fail("NOT_FOUND", `Building ${buildingCode} not found`, 404);

    await query(
      `INSERT INTO public.duty_instances (user_id, building_id, shift_date, shift_type, starts_at, ends_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [userId, bRows[0].id, shiftDate, shiftType, startsAt, endsAt],
    );
    await logAuditEvent({
      action: "DUTY_INSTANCE_CREATED",
      userId: auth.userId,
      userName: await userNameOf(auth.userId),
      userRole: auth.role,
      details: { userId, buildingCode, shiftDate, shiftType, startsAt, endsAt },
    });
    await notifyDutyUser(userId,
      "Duty shift assigned",
      `You have been assigned a ${shiftType} shift at ${buildingCode} on ${shiftDate}.`,
      auth);
    return ok({ userId, buildingCode, shiftDate });
  }

  if (kind === "publish") {
    // Materialize recurring duty_shifts into duty_instances for a date range.
    const buildingCode = body.building_code as string | null;
    const from = body.from as string;
    const to = body.to as string;
    if (!from || !to) return fail("BAD_INPUT", "from and to required");

    const allBuildings = await (await query<{ id: string; code: string }>(`SELECT id, code FROM hostel_buildings`)).rows;
    const targetBuildings = buildingCode
      ? allBuildings.filter((b) => b.code === buildingCode)
      : allBuildings;

    let created = 0;
    for (const b of targetBuildings) {
      const { rows: shifts } = await query<{
        id: string; user_id: string; weekday: number;
        shift_type: string; start_time: string; end_time: string;
      }>(
        `SELECT id, user_id, weekday, shift_type, start_time::text, end_time::text
           FROM public.duty_shifts
          WHERE building_id = $1 AND enabled`,
        [b.id],
      );
      // Iterate dates in [from, to]
      const date = new Date(from + "T00:00:00Z");
      const endDate = new Date(to + "T00:00:00Z");
      while (date <= endDate) {
        const dstr = date.toISOString().slice(0, 10);
        const dateWeekday = date.getUTCDay(); // JS: 0=Sun..6=Sat
        for (const s of shifts) {
          if (s.weekday !== dateWeekday) continue;
          // Skip if an instance already exists for this user+building+date
          const { rows: existing } = await query(
            `SELECT 1 FROM public.duty_instances
              WHERE user_id = $1 AND building_id = $2 AND shift_date = $3`,
            [s.user_id, b.id, dstr],
          );
          if (existing.length > 0) continue;
          await query(
            `INSERT INTO public.duty_instances (shift_id, user_id, building_id, shift_date, shift_type, starts_at, ends_at)
             VALUES ($1, $2, $3, $4, $5,
                     ($4::date + $6::time),
                     ($4::date + $7::time))`,
            [s.id, s.user_id, b.id, dstr, s.shift_type, s.start_time, s.end_time],
          );
          created++;
        }
        date.setUTCDate(date.getUTCDate() + 1);
      }
    }
    await logAuditEvent({
      action: "DUTY_SCHEDULE_PUBLISHED",
      userId: auth.userId,
      userName: await userNameOf(auth.userId),
      userRole: auth.role,
      details: { buildingCode: buildingCode ?? "ALL", from, to, created },
    });
    // Notify each distinct assignee who received a new instance in this range.
    try {
      const { rows: assignees } = await query<{ user_id: string }>(
        `SELECT DISTINCT user_id FROM public.duty_instances
          WHERE shift_date BETWEEN $1 AND $2 ${buildingCode ? "AND building_id = (SELECT id FROM public.hostel_buildings WHERE code = $3)" : ""}
          ORDER BY user_id`,
        buildingCode ? [from, to, buildingCode] : [from, to],
      );
      for (const a of assignees) {
        await notifyDutyUser(a.user_id,
          "Duty roster published",
          `Your duty roster for ${from} to ${to} has been published.`,
          auth);
      }
    } catch (e) {
      console.error("[duty] publish notify failed", e instanceof Error ? e.message : e);
    }
    return ok({ created });
  }

  if (kind === "swap") {
    // Move a dated instance to another caretaker.
    const instanceId = body.instance_id as string;
    const newUser = body.new_user_id as string;
    if (!instanceId || !newUser) {
      return fail("BAD_INPUT", "instance_id and new_user_id required");
    }
    const { rows: inst } = await query<{
      id: string; user_id: string; building_id: string; shift_date: string;
    }>(
      `SELECT id, user_id, building_id, shift_date::text FROM public.duty_instances WHERE id = $1`,
      [instanceId],
    );
    if (!inst[0]) return fail("NOT_FOUND", "Instance not found", 404);
    await query(
      `UPDATE public.duty_instances
          SET user_id = $2, swapped_from = $3, updated_at = NOW()
        WHERE id = $1`,
      [instanceId, newUser, inst[0].user_id],
    );
    await logAuditEvent({
      action: "DUTY_INSTANCE_SWAPPED",
      userId: auth.userId,
      userName: await userNameOf(auth.userId),
      userRole: auth.role,
      details: { instanceId, fromUser: inst[0].user_id, toUser: newUser },
    });
    await notifyDutyUser(inst[0].user_id,
      "Duty shift swapped away",
      `Your shift on ${inst[0].shift_date} has been reassigned to another caretaker.`,
      auth);
    await notifyDutyUser(newUser,
      "Duty shift assigned (swap)",
      `A shift on ${inst[0].shift_date} has been swapped to you.`,
      auth);
    return ok({ instanceId, fromUser: inst[0].user_id, toUser: newUser });
  }

  if (kind === "checkin" || kind === "checkout") {
    // Record ACTUAL attendance on shift (migration 20271230000014).
    const instanceId = body.instance_id as string;
    if (!instanceId) return fail("BAD_INPUT", "instance_id required");
    const column = kind === "checkin" ? "checked_in_at" : "checked_out_at";
    const newStatus = kind === "checkin" ? "in_progress" : "completed";

    // Caretakers may only mark their OWN instances (building scope was the
    // old integrity check; ownership is stricter and correct here).
    const { rows: inst } = await query<{ user_id: string; checked_in_at: string | null; checked_out_at: string | null }>(
      `SELECT user_id, checked_in_at, checked_out_at FROM public.duty_instances WHERE id = $1`,
      [instanceId],
    );
    if (!inst[0]) return fail("NOT_FOUND", "Instance not found", 404);
    if (!isAdmin(auth) && inst[0].user_id !== auth.userId) {
      return fail("FORBIDDEN", "You can only check in/out your own duty", 403);
    }
    if (kind === "checkin" && inst[0].checked_in_at) {
      return fail("CONFLICT", "Already checked in", 409);
    }
    if (kind === "checkout" && inst[0].checked_out_at) {
      return fail("CONFLICT", "Already checked out", 409);
    }
    if (kind === "checkout" && !inst[0].checked_in_at) {
      return fail("BAD_INPUT", "Check in before checking out", 400);
    }

    await query(
      `UPDATE public.duty_instances
          SET ${column} = NOW(), status = $2, updated_at = NOW()
        WHERE id = $1`,
      [instanceId, newStatus],
    );
    await logAuditEvent({
      action: kind === "checkin" ? "DUTY_CHECKED_IN" : "DUTY_CHECKED_OUT",
      userId: auth.userId,
      userName: await userNameOf(auth.userId),
      userRole: auth.role,
      details: { instanceId, at: "NOW()" },
    });
    return ok({ instanceId, kind });
  }

  if (kind === "complete") {
    // Mark an instance completed / missed / in_progress.
    const instanceId = body.instance_id as string;
    const status = body.status as string;
    if (!instanceId || !status) {
      return fail("BAD_INPUT", "instance_id and status required");
    }
    if (!["scheduled", "in_progress", "completed", "missed"].includes(status)) {
      return fail("BAD_INPUT", "status must be scheduled|in_progress|completed|missed");
    }
    // Caretakers may only update their own building's instances.
    if (!isAdmin(auth)) {
      const buildingScope = await callerBuilding(auth);
      const { rows: inst } = await query<{ building_id: string }>(
        `SELECT building_id FROM public.duty_instances WHERE id = $1`,
        [instanceId],
      );
      if (!inst[0]) return fail("NOT_FOUND", "Instance not found", 404);
      const { rows: bRows } = await query<{ code: string }>(
        `SELECT code FROM hostel_buildings WHERE id = $1`,
        [inst[0].building_id],
      );
      if (buildingScope && bRows[0]?.code !== buildingScope) {
        return fail("FORBIDDEN", "You can only update duty in your assigned hostel", 403);
      }
    }
    await query(
      `UPDATE public.duty_instances SET status = $2, updated_at = NOW() WHERE id = $1`,
      [instanceId, status],
    );
    await logAuditEvent({
      action: "DUTY_INSTANCE_STATUS",
      userId: auth.userId,
      userName: await userNameOf(auth.userId),
      userRole: auth.role,
      details: { instanceId, status },
    });
    return ok({ instanceId, status });
  }

  return fail("BAD_INPUT", `Unknown kind: ${kind}`);
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
export const POST = withMutationGuard(implPost, { requiredRole: READ_ROLES });
