// src/app/api/hostel-structure/route.ts
// GET  — list buildings + rooms (role-scoped: admin/sysadmin = all,
//        L1-L3 = only their assigned building via users.assigned_hostel).
// POST — create a building or a room (admin/sysadmin).
//        body: { kind: "building" | "room", ...fields }
//
// The read-only view for caretakers lives in /api/hostel-roster (separate route).

import { NextRequest } from "next/server";
import { withAuthorization, type AuthContext } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { logAuditEvent } from "@/lib/audit";
import type { Role } from "@/lib/roles";

const READ_ROLES: Role[] = ["admin", "sysadmin", "caretaker", "deputy_warden", "hostel_manager", "principal", "vice_principal"];
const WRITE_ROLES: Role[] = ["admin", "sysadmin"];

async function callerBuilding(auth: AuthContext): Promise<{ building: string | null; isAdmin: boolean }> {
  const isAdmin = WRITE_ROLES.includes(auth.role);
  if (isAdmin) return { building: null, isAdmin };
  const { rows } = await query<{ assigned_hostel: string | null }>(
    `SELECT assigned_hostel FROM users WHERE id = $1`,
    [auth.userId],
  );
  return { building: rows[0]?.assigned_hostel ?? null, isAdmin: false };
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!READ_ROLES.includes(auth.role)) return fail("FORBIDDEN", "Role has no hostel structure visibility", 403);
  const { building, isAdmin } = await callerBuilding(auth);
  const gender = req.nextUrl.searchParams.get("gender");  // "male" | "female"

  let where = isAdmin ? "TRUE" : `b.code = $1`;
  const params: unknown[] = isAdmin ? [] : [building ?? ""];
  if (gender && (gender === "male" || gender === "female")) {
    where += isAdmin ? ` AND b.gender = $1` : ` AND b.gender = $2`;
    params.push(gender);
  }

  const { rows } = await query<{
    id: string;
    code: string;
    name: string;
    gender: string;
    total_floors: number;
    curfew_time: string;
    status: string;
    rooms_total: number;
    rooms_occupied: number;
    beds_total: number;
    students_current: number;
  }>(
    `SELECT b.id, b.code, b.name, b.gender, b.total_floors, b.curfew_time, b.status,
            (SELECT COUNT(*) FROM hostel_rooms r WHERE r.building_id = b.id) AS rooms_total,
            (SELECT COUNT(*) FROM hostel_rooms r WHERE r.building_id = b.id AND r.current_occupancy > 0) AS rooms_occupied,
            (SELECT COALESCE(SUM(r.bed_capacity), 0) FROM hostel_rooms r WHERE r.building_id = b.id) AS beds_total,
            (SELECT COUNT(*) FROM student_details sd WHERE sd.hostel_block = b.code) AS students_current
       FROM hostel_buildings b
      WHERE ${where}
      ORDER BY b.code`,
    params,
  );

  const includeCategorization = req.nextUrl.searchParams.get("include") === "categorization";
  let categorization = null;
  if (includeCategorization && (auth.role === "admin" || auth.role === "sysadmin")) {
    const scopeWhere = isAdmin ? "TRUE" : `sd.hostel_block = $1`;
    const scopeParams: unknown[] = isAdmin ? [] : [building ?? ""];
    const { rows: catRows } = await query<{
      student_type: string;
      year: number | null;
      gender: string | null;
    }>(
      `SELECT sd.student_type, sd.year, sd.gender
         FROM student_details sd
         JOIN users u ON u.id = sd.user_id
        WHERE u.status = 'ACTIVE'
          AND ${scopeWhere}`,
      scopeParams,
    );

    const TYPE_LABELS: Record<string, string> = {
      HM: "Hosteller (M)", HF: "Hosteller (F)", DM: "Day scholar (M)", DF: "Day scholar (F)",
    };
    const yearLabel = (y: number | null) =>
      y == null ? "Unknown year" : `${y}${y === 1 ? "st" : y === 2 ? "nd" : y === 3 ? "rd" : "th"} year`;

    const byType = new Map<string, number>();
    const byYear = new Map<string, number>();
    const byGender = new Map<string, number>();
    let hostellers = 0;
    let dayScholars = 0;
    for (const r of catRows) {
      byType.set(r.student_type, (byType.get(r.student_type) ?? 0) + 1);
      const yk = yearLabel(r.year);
      byYear.set(yk, (byYear.get(yk) ?? 0) + 1);
      const gk = r.gender === "male" ? "Male" : r.gender === "female" ? "Female" : (r.gender ?? "Unknown");
      byGender.set(gk, (byGender.get(gk) ?? 0) + 1);
      if (r.student_type === "HM" || r.student_type === "HF") hostellers++;
      else if (r.student_type === "DM" || r.student_type === "DF") dayScholars++;
    }

    categorization = {
      by_type: [...byType.entries()].map(([code, count]) => ({ code, label: TYPE_LABELS[code] ?? code, count })),
      by_year: [...byYear.entries()].map(([label, count]) => ({ code: label, label, count })),
      by_gender: [...byGender.entries()].map(([code, count]) => ({ code, label: code, count })),
      hostellers,
      day_scholars: dayScholars,
    };
  }

  return ok({ buildings: rows, total: rows.length, categorization });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!WRITE_ROLES.includes(auth.role)) return fail("FORBIDDEN", "Admin/sysadmin required", 403);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = (body.kind as string | undefined) ?? "building";

  if (kind === "building") {
    const code = (body.code as string | undefined)?.trim().toUpperCase();
    const name = (body.name as string | undefined)?.trim();
    const gender = (body.gender as string | undefined) ?? "male";
    const totalFloors = Number(body.total_floors ?? 1);
    if (!code || !name) return fail("BAD_INPUT", "code + name required", 400);
    if (!["male", "female", "mixed"].includes(gender)) return fail("BAD_INPUT", "gender must be male|female|mixed", 400);

    try {
      await query(
        `INSERT INTO hostel_buildings (code, name, gender, total_floors, curfew_time)
         VALUES ($1, $2, $3, $4, $5)`,
        [code, name, gender, totalFloors, (body.curfew_time as string) ?? "21:00"],
        { currentUserId: auth.userId, currentRole: auth.role },
      );
    } catch (err) {
      if (String(err).includes("duplicate key")) return fail("DUPLICATE", `Building code ${code} exists`, 409);
      throw err;
    }
    await logAuditEvent({
      action: "HOSTEL_BUILDING_CREATED",
      userId: auth.userId,
      userName: "",
      userRole: auth.role,
      details: { code, name, gender, totalFloors },
    });
    return ok({ created: "building", code });
  }

  if (kind === "assign") {
    // Assign (or unassign, with room_id=null) a student to a room.
    const studentUserId = body.student_user_id as string | undefined;
    const roomId = (body.room_id as string | null) ?? null;
    if (!studentUserId) return fail("BAD_INPUT", "student_user_id required", 400);
    await query(
      `UPDATE student_details SET room_id = $2, hostel_block = $3, room_number = $4
         WHERE user_id = $1`,
      [studentUserId, roomId, (body.hostel_block as string) ?? null, (body.room_number as string) ?? null],
      { currentUserId: auth.userId, currentRole: auth.role },
    );
    await logAuditEvent({
      action: "STUDENT_ROOM_ASSIGNED",
      userId: auth.userId,
      userName: "",
      userRole: auth.role,
      details: { studentUserId, roomId },
    });
    return ok({ assigned: studentUserId, roomId });
  }

  if (kind === "room") {
    const buildingId = body.building_id as string | undefined;
    const floorNumber = Number(body.floor_number ?? 1);
    const roomNumber = (body.room_number as string | undefined)?.trim();
    const bedCapacity = Number(body.bed_capacity ?? 4);
    if (!buildingId || !roomNumber) return fail("BAD_INPUT", "building_id + room_number required", 400);

    try {
      await query(
        `INSERT INTO hostel_rooms (building_id, floor_number, room_number, bed_capacity, block_label, gender, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          buildingId,
          floorNumber,
          roomNumber,
          bedCapacity,
          (body.block_label as string) ?? null,
          (body.gender as string) ?? null,
          (body.status as string) ?? "vacant",
        ],
        { currentUserId: auth.userId, currentRole: auth.role },
      );
    } catch (err) {
      if (String(err).includes("duplicate key")) return fail("DUPLICATE", `Room ${roomNumber} on floor ${floorNumber} exists in that building`, 409);
      throw err;
    }
    await logAuditEvent({
      action: "HOSTEL_ROOM_CREATED",
      userId: auth.userId,
      userName: "",
      userRole: auth.role,
      details: { buildingId, floorNumber, roomNumber, bedCapacity },
    });
    return ok({ created: "room", buildingId, roomNumber });
  }

  return fail("BAD_INPUT", 'kind must be "building" or "room"', 400);
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
export const POST = withMutationGuard(implPost, { requiredRole: WRITE_ROLES });
