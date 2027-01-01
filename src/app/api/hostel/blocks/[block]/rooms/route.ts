// src/app/api/hostel/blocks/[block]/rooms/route.ts
// GET /api/hostel/blocks/[block]/rooms — rooms + occupants inside a hostel block.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/db";
import { allowedHostelBlock } from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";

const HOSTEL_ROLES = [
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "principal",
  "admin",
  "sysadmin",
  "supervisor",
];

interface RoomRow {
  room_id: string;
  room_number: string;
  floor: number;
  capacity: number;
  live_occupancy: number;
  available: number;
  fill_status: "under" | "at" | "over";
  recommendation: string | null;
  occupants: Array<{ id: string; name: string | null; roll: string | null }>;
}

function getBlock(req: NextRequest): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[segments.length - 2] ?? "");
}

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!HOSTEL_ROLES.includes(auth.role)) {
    return fail("FORBIDDEN", "Not allowed", 403);
  }

  const block = getBlock(req);
  if (!block) return fail("VALIDATION_ERROR", "block required", 400);

  const allowed = await allowedHostelBlock(auth);

  // Undefined = not privileged and no assigned hostel → may see nothing.
  if (allowed === undefined) {
    return fail("FORBIDDEN", "no hostel block assigned to your account", 403);
  }
  // A specific block string = scoped; caller may only see their own block.
  if (allowed !== null && allowed !== block) {
    return fail(
      "FORBIDDEN",
      `block '${block}' is outside your assigned hostel '${allowed}'`,
      403,
    );
  }
  // allowed === null → privileged; may see every block.

  const { rows } = await query<RoomRow>(
    `
    SELECT
      r.id::text AS room_id,
      r.room_number,
      r.floor_number::int AS floor,
      r.bed_capacity::int AS capacity,
      r.current_occupancy::int AS live_occupancy,
      GREATEST(r.bed_capacity - r.current_occupancy, 0)::int AS available,
      CASE
        WHEN r.current_occupancy < r.bed_capacity THEN 'under'
        WHEN r.current_occupancy = r.bed_capacity THEN 'at'
        ELSE 'over'
      END AS fill_status,
      CASE
        WHEN r.current_occupancy >= r.bed_capacity
        THEN 'Full — recommend moving new students to another room or block'
        ELSE NULL
      END AS recommendation,
      COALESCE(stu.occupants, ARRAY[]::jsonb[]) AS occupants
    FROM public.hostel_rooms r
    JOIN public.hostel_buildings hb ON hb.id = r.building_id
    LEFT JOIN (
      SELECT r3.id AS room_id,
             array_agg(
               jsonb_build_object('id', u.id::text, 'name', u.name, 'roll', u.unique_id)
               ORDER BY u.unique_id
             ) FILTER (WHERE u.id IS NOT NULL) AS occupants
      FROM public.hostel_rooms r3
      JOIN public.hostel_buildings hb3 ON hb3.id = r3.building_id
      JOIN public.student_details sd ON sd.room_number = r3.room_number AND sd.hostel_block = hb3.code
      JOIN public.users u ON u.id = sd.user_id
      WHERE hb3.code = $1
      GROUP BY r3.id
    ) stu ON stu.room_id = r.id
    WHERE hb.code = $1
      AND r.status = 'active'
    ORDER BY r.floor_number ASC, r.room_number ASC;
    `,
    [block],
    { currentRole: auth.role, currentUserId: auth.userId },
  );

  return ok({ block, rooms: rows });
}

export const GET = withAuthorization(handleGet);
