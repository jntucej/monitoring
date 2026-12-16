// GET /api/hostel-roster — caretaker's assigned-building roster.
// Response contract matches src/app/(approver)/caretaker/roster/page.tsx:
//   { building, blocks: [{block, floors: [{floor, rooms[]}] }],
//     unassigned_students, summary }
// Scope: admin/sysadmin see every building; caretaker/warden-class roles
// see only their assigned hostel (users.assigned_hostel matches
// hostel_buildings.code). Students join on student_details.hostel_block
// (= building code) + room_number.
import { NextRequest } from "next/server";
import { withAuthorization, type AuthContext } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import { errMsg } from "@/lib/err-msg";
import type { Role } from "@/lib/roles";

const READ_ROLES: Role[] = [
  "admin", "sysadmin", "caretaker", "deputy_warden", "hostel_manager",
  "principal", "vice_principal",
];
const ALL_BUILDING_ROLES: Role[] = ["admin", "sysadmin", "principal", "vice_principal"];

interface StudentRow {
  name: string; roll: string; student_type: string | null;
  room_number: string | null; hostel_block: string | null;
  gender?: string | null;
}
interface RoomRow {
  room_number: string; floor_number: number; bed_capacity: number;
  current_occupancy: number; status: string; block_label: string | null;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    let buildingFilter: string | null = null;
    if (!ALL_BUILDING_ROLES.includes(auth.role)) {
      const { rows } = await query<{ assigned_hostel: string | null }>(
        `SELECT assigned_hostel FROM users WHERE id = $1`, [auth.userId]);
      buildingFilter = rows[0]?.assigned_hostel ?? null;
      if (!buildingFilter) {
        return fail("FORBIDDEN", "no hostel assigned to this caretaker", 403);
      }
    }

    const requested = req.nextUrl.searchParams.get("building");
    const gender = req.nextUrl.searchParams.get("gender");  // "male" | "female"
    const buildingCode = requested ?? buildingFilter;

    const { rows: buildings } = buildingCode
      ? await query<{ code: string; name: string; gender: string }>(
          `SELECT code, name, gender FROM public.hostel_buildings WHERE code = $1 AND status = 'active' ORDER BY code`,
          [buildingCode])
      : await query<{ code: string; name: string; gender: string }>(
          `SELECT code, name, gender FROM public.hostel_buildings WHERE status = 'active' ORDER BY code`);

    // Filter buildings by gender if specified
    const filteredBuildings = gender && (gender === "male" || gender === "female")
      ? buildings.filter((b: { gender: string }) => b.gender === gender)
      : buildings;

    const building = filteredBuildings[0] ?? null;
    if (!building) {
      return ok({ building: null, blocks: [], unassigned_students: [], summary: null });
    }

    const { rows: rooms } = await query<RoomRow>(
      `SELECT room_number, floor_number, bed_capacity, current_occupancy, status, block_label
       FROM public.hostel_rooms
       WHERE building_id = (SELECT id FROM public.hostel_buildings WHERE code = $1)
       ORDER BY COALESCE(block_label, ''), floor_number, room_number`,
      [building.code]);

    let studentFilter = "sd.hostel_block = $1";  // building.code
    const studentParams: unknown[] = [building.code];
    if (gender && (gender === "male" || gender === "female")) {
      studentFilter += ` AND sd.gender = $2`;
      studentParams.push(gender);
    }
    const { rows: students } = await query<StudentRow>(
      `SELECT u.name, sd.roll AS roll, sd.student_type, sd.room_number, sd.hostel_block, sd.gender AS gender
       FROM public.student_details sd JOIN public.users u ON u.id = sd.user_id
       WHERE ${studentFilter} AND u.deleted_at IS NULL
       ORDER BY sd.room_number, u.name`,
      studentParams);

    // Group students by room_number.
    const byRoom = new Map<string, StudentRow[]>();
    const unassigned: StudentRow[] = [];
    for (const s of students) {
      if (!s.room_number) { unassigned.push(s); continue; }
      const arr = byRoom.get(s.room_number) ?? [];
      arr.push(s);
      byRoom.set(s.room_number, arr);
    }

    // blocks -> floors -> rooms
    const blocksMap = new Map<string, Map<number, RoomRow[]>>();
    for (const r of rooms) {
      const block = r.block_label ?? building.code;
      const byFloor = blocksMap.get(block) ?? new Map<number, RoomRow[]>();
      const arr = byFloor.get(r.floor_number) ?? [];
      arr.push(r);
      byFloor.set(r.floor_number, arr);
      blocksMap.set(block, byFloor);
    }

    const blocks = [...blocksMap.entries()].map(([block, byFloor]) => ({
      block,
      floors: [...byFloor.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([floor, rs]) => ({
          floor,
          rooms: rs.map((r) => ({
            room_number: r.room_number,
            floor: r.floor_number,
            bed_capacity: r.bed_capacity,
            current_occupancy: r.current_occupancy,
            status: r.status,
            students: (byRoom.get(r.room_number) ?? []).map((s) => ({
              name: s.name, roll: s.roll, student_type: s.student_type ?? "", room_number: s.room_number,
            })),
          })),
        })),
    }));

    const totalBeds = rooms.reduce((n, r) => n + r.bed_capacity, 0);
    const occupiedBeds = rooms.reduce((n, r) => n + r.current_occupancy, 0);
    return ok({
      building,
      blocks,
      unassigned_students: unassigned.map((s) => ({
        name: s.name, roll: s.roll, student_type: s.student_type ?? "",
      })),
      summary: {
        total_students: students.length,
        total_beds: totalBeds,
        occupied_beds: occupiedBeds,
        vacant_beds: Math.max(0, totalBeds - occupiedBeds),
        occupancy_pct: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0,
      },
    });
  } catch (e) {
    return fail("DB_ERROR", errMsg(e), 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
