// src/app/api/hostel/blocks/route.ts
// GET /api/hostel/blocks — occupancy summary per hostel block.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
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

interface BlockRow {
  block: string;
  name: string;
  gender: string;
  total: number;
  capacity: number;
  occupied: number;
  live_occupancy: number;
  available: number;
  fill_status: "under" | "at" | "over";
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!HOSTEL_ROLES.includes(auth.role)) {
    return ok({ blocks: [] });
  }

  const allowed = await allowedHostelBlock(auth);

  // Not privileged and no assigned hostel → may see nothing.
  if (allowed === undefined) {
    return ok({ blocks: [] });
  }

  const blockFilter = allowed ?? null; // null = see all; string = one block

  const { rows } = await query<BlockRow>(
    `
    SELECT
      hb.code AS block,
      hb.name,
      hb.gender,
      COALESCE(sd.total_students, 0)::int AS total,
      COALESCE(rm.capacity, 0)::int AS capacity,
      COALESCE(rm.current_occupancy, 0)::int AS occupied,
      COALESCE(rm.current_occupancy, 0)::int AS live_occupancy,
      GREATEST(COALESCE(rm.capacity, 0) - COALESCE(rm.current_occupancy, 0), 0)::int AS available,
      CASE
        WHEN COALESCE(rm.current_occupancy, 0) < COALESCE(rm.capacity, 0) THEN 'under'
        WHEN COALESCE(rm.current_occupancy, 0) = COALESCE(rm.capacity, 0) THEN 'at'
        ELSE 'over'
      END AS fill_status
    FROM public.hostel_buildings hb
    LEFT JOIN (
      -- Count every configured room, whatever its status: a room under
      -- maintenance or reserved still holds beds, and filtering on a status
      -- value rooms don't have ('active') made capacity come back zero.
      SELECT building_id,
             SUM(bed_capacity)::int AS capacity,
             SUM(current_occupancy)::int AS current_occupancy
      FROM public.hostel_rooms
      GROUP BY building_id
    ) rm ON rm.building_id = hb.id
    LEFT JOIN (
      SELECT hostel_block, COUNT(*)::int AS total_students
      FROM public.student_details
      WHERE hostel_block IS NOT NULL
      GROUP BY hostel_block
    ) sd ON sd.hostel_block = hb.code
    WHERE hb.status = 'active'
      AND ($1::text IS NULL OR hb.code = $1::text)
    ORDER BY hb.code;
    `,
    [blockFilter],
    { currentRole: auth.role, currentUserId: auth.userId },
  );

  return ok({ blocks: rows });
}

export const GET = withAuthorization(handleGet);
