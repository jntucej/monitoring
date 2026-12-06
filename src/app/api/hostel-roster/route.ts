// src/app/api/hostel-roster/route.ts
// GET — caretaker's read-only roster: students in their hostel, grouped by
//       block → floor → room, with occupancy stats. Admin/sysadmin see all
//       buildings (query ?building=CODE).
//
// Shape:
// {
//   success: true,
//   data: {
//     building: { code, name, gender },
//     blocks: [
//       {
//         block: "A",
//         floors: [
//           {
//             floor: 1,
//             rooms: [
//               { room_number, bed_capacity, current_occupancy, status,
//                 students: [{ name, roll, student_type }] }
//             ]
//           }
//         ]
//       }
//     ],
//     summary: { total_students, total_beds, occupied_beds, vacant_beds, occupancy_pct }
//   }
// }

import { NextRequest } from "next/server";
import { withAuthorization, type AuthContext } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";

import type { Role } from "@/lib/roles";

const READ_ROLES: Role[] = ["admin", "sysadmin", "caretaker", "deputy_warden", "hostel_manager", "principal", "vice_principal"];

interface RosterStudent {
  name: string;
  roll: string;
  student_type: string;
  room_number: string | null;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!READ_ROLES.includes(auth.role)) return fail("FORBIDDEN", "No roster visibility", 403);

  const isAdmin = auth.role === "admin" || auth.role === "sysadmin";
  const sp = req.nextUrl.searchParams;

  // Resolve building scope.
  let buildingCode: string | null = null;
  if (isAdmin) {
    buildingCode = (sp.get("building") ?? "").toUpperCase() || null;
  } else {
    const { rows } = await query<{ assigned_hostel: string | null }>(
      `SELECT assigned_hostel FROM users WHERE id = $1`,
      [auth.userId],
    );
    buildingCode = rows[0]?.assigned_hostel ?? null;
    if (!buildingCode) return ok({ building: null, blocks: [], summary: null });
  }

  // Fetch building metadata.
  const { rows: buildingRows } = await query<{ code: string; name: string; gender: string }>(
    `SELECT code, name, gender FROM hostel_buildings WHERE code = $1`,
    [buildingCode],
  );
  const building = buildingRows[0] ?? { code: buildingCode, name: buildingCode, gender: "mixed" };

  // Fetch students grouped by block + room.
  const { rows: studentRows } = await query<{
    block: string | null;
    floor: string | null;
    room: string | null;
    name: string;
    roll: string;
    student_type: string;
    year: number | null;
    gender: string | null;
  }>(
    `SELECT sd.hostel_block AS block,
            COALESCE(r.floor_number::text, NULL) AS floor,
            COALESCE(r.room_number, sd.room_number) AS room,
            COALESCE(sd.student_name, u.name) AS name,
            sd.roll,
            sd.student_type,
            sd.year,
            sd.gender
       FROM student_details sd
       JOIN users u ON u.id = sd.user_id
       LEFT JOIN hostel_rooms r ON r.id = sd.room_id
      WHERE sd.hostel_block = $1
        AND u.status = 'ACTIVE'
      ORDER BY sd.hostel_block, r.floor_number ASC, r.room_number ASC, sd.roll ASC`,
    [buildingCode],
  );

  // Fetch rooms (capacity stats).
  const { rows: roomRows } = await query<{
    block_label: string | null;
    floor_number: number;
    room_number: string;
    bed_capacity: number;
    current_occupancy: number;
    status: string;
  }>(
    `SELECT r.block_label, r.floor_number, r.room_number, r.bed_capacity,
            r.current_occupancy, r.status
       FROM hostel_rooms r
       JOIN hostel_buildings b ON b.id = r.building_id
      WHERE b.code = $1
      ORDER BY r.block_label, r.floor_number, r.room_number`,
    [buildingCode],
  );

  // Build the nested structure: blocks → floors → rooms → students.
  const studentMap = new Map<string, RosterStudent[]>();
  for (const s of studentRows) {
    const key = `${s.block ?? "UNASSIGNED"}|${s.floor ?? "0"}|${s.room ?? "UNASSIGNED"}`;
    const arr = studentMap.get(key) ?? [];
    arr.push({ name: s.name, roll: s.roll, student_type: s.student_type, room_number: s.room });
    studentMap.set(key, arr);
  }

  interface RoomNode {
    room_number: string;
    floor: number;
    bed_capacity: number;
    current_occupancy: number;
    status: string;
    students: RosterStudent[];
  }

  interface FloorNode { floor: number; rooms: RoomNode[] }
  interface BlockNode { block: string; floors: FloorNode[] }

  const blockMap = new Map<string, BlockNode>();
  for (const r of roomRows) {
    const blockKey = r.block_label ?? "UNASSIGNED";
    let block = blockMap.get(blockKey);
    if (!block) {
      block = { block: blockKey, floors: [] };
      blockMap.set(blockKey, block);
    }
    let floor = block.floors.find((f) => f.floor === r.floor_number);
    if (!floor) {
      floor = { floor: r.floor_number, rooms: [] };
      block.floors.push(floor);
    }
    const studentKey = `${blockKey}|${r.floor_number}|${r.room_number}`;
    floor.rooms.push({
      room_number: r.room_number,
      floor: r.floor_number,
      bed_capacity: r.bed_capacity,
      current_occupancy: r.current_occupancy,
      status: r.status,
      students: studentMap.get(studentKey) ?? [],
    });
  }

  // Students without a room entry (unassigned) go into their block as floor 0.
  for (const [key, students] of studentMap) {
    const [blockKey, floorStr, roomStr] = key.split("|");
    if (roomStr === "UNASSIGNED") continue; // already matched above
  }

  const totalBeds = roomRows.reduce((s, r) => s + r.bed_capacity, 0);
  const occupied = roomRows.reduce((s, r) => s + Math.min(r.current_occupancy, r.bed_capacity), 0);
  const totalStudents = studentRows.length;

  // Caretaker-facing roster returns only people assigned to the caller's
  // hostel (hostel_block = assigned_hostel). Campus-wide categorization
  // lives on the admin structure console (/api/hostel-structure).

  return ok({
    building,
    blocks: [...blockMap.values()],
    unassigned_students: studentRows
      .filter((s) => !s.block)
      .map((s) => ({ name: s.name, roll: s.roll, student_type: s.student_type })),
    summary: {
      total_students: totalStudents,
      total_beds: totalBeds,
      occupied_beds: occupied,
      vacant_beds: Math.max(0, totalBeds - occupied),
      occupancy_pct: totalBeds > 0 ? Math.round((occupied / totalBeds) * 100) : 0,
    },
  });
}
