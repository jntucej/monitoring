// src/app/api/hostel/blocks/[block]/rooms/[room]/assign/route.ts
// POST /api/hostel/blocks/[block]/rooms/[room]/assign — assign (or move) a student to a room.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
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

interface AssignBody {
  roll: string;
}

function getSegment(req: NextRequest, name: string): string {
  const segments = new URL(req.url).pathname.split("/").filter(Boolean);
  const idx = segments.indexOf(name);
  return idx >= 0 ? decodeURIComponent(segments[idx + 1] ?? "") : "";
}

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  if (!HOSTEL_ROLES.includes(auth.role)) {
    return fail("FORBIDDEN", "Not allowed to assign hostel rooms", 403);
  }

  const block = getSegment(req, "blocks");
  const room = getSegment(req, "rooms");
  if (!block || !room)
    return fail("VALIDATION_ERROR", "block and room required", 400);

  const allowed = await allowedHostelBlock(auth);
  if (allowed === undefined) {
    return fail("FORBIDDEN", "no hostel block assigned to your account", 403);
  }
  if (allowed !== null && allowed !== block) {
    return fail(
      "FORBIDDEN",
      `block '${block}' is outside your assigned hostel '${allowed}'`,
      403,
    );
  }

  let body: AssignBody;
  try {
    body = await req.json();
  } catch {
    return fail("VALIDATION_ERROR", "invalid JSON body", 400);
  }
  const roll = typeof body?.roll === "string" ? body.roll.trim() : "";
  if (!roll) return fail("VALIDATION_ERROR", "roll is required", 400);

  const ctx = { currentRole: auth.role, currentUserId: auth.userId };

  // Resolve target room + hostel building (authoritative capacity).
  const target = await query<{
    room_id: string;
    room_number: string;
    bed_capacity: number;
    current_occupancy: number;
    room_gender: string | null;
    building_gender: string;
    block_code: string;
  }>(
    `SELECT r.id::text AS room_id, r.room_number, r.bed_capacity::int AS bed_capacity,
            r.current_occupancy::int AS current_occupancy, r.gender AS room_gender,
            hb.gender AS building_gender, hb.code AS block_code
     FROM public.hostel_rooms r
     JOIN public.hostel_buildings hb ON hb.id = r.building_id
     WHERE hb.code = $1 AND r.room_number = $2 AND r.status = 'active'
     LIMIT 1`,
    [block, room],
    ctx,
  );
  if (!target.rows.length)
    return fail("NOT_FOUND", "hostel room not found", 404);
  const t = target.rows[0];

  // Resolve student.
  const student = await query<{
    user_id: string;
    roll: string;
    name: string | null;
    gender: string | null;
    student_type: string | null;
    hostel_block: string | null;
    room_number: string | null;
  }>(
    `SELECT sd.user_id::text AS user_id, sd.roll, u.name, sd.gender, sd.student_type,
            sd.hostel_block, sd.room_number
     FROM public.student_details sd
     JOIN public.users u ON u.id = sd.user_id
     WHERE sd.roll = $1`,
    [roll],
    ctx,
  );
  if (!student.rows.length) return fail("NOT_FOUND", "student not found", 404);
  const s = student.rows[0];

  // Must be a hostel resident.
  if (!["HM", "HF"].includes(s.student_type ?? "")) {
    return fail(
      "VALIDATION_ERROR",
      `${s.roll} is not a hostel resident (type ${s.student_type ?? "none"})`,
      400,
    );
  }

  // Block consistency: student's hostel_block must match the room's block.
  if (s.hostel_block && s.hostel_block !== t.block_code) {
    return fail(
      "VALIDATION_ERROR",
      `${s.roll} is registered in block ${s.hostel_block}, not ${t.block_code}. Update the student's block first.`,
      400,
    );
  }

  // Gender compatibility: mixed rooms admit all; single-gender rooms admit matching gender.
  const effGender = t.room_gender ?? t.building_gender;
  if (effGender !== "mixed" && s.gender && s.gender !== effGender) {
    return fail(
      "VALIDATION_ERROR",
      `${s.roll} (${s.gender}) cannot be assigned to ${t.room_number} (${t.block_code}, ${effGender} hostel)`,
      400,
    );
  }

  // Already assigned to this room → idempotent success.
  if (s.room_number === t.room_number) {
    return ok({
      block: t.block_code,
      room: t.room_number,
      student: { user_id: s.user_id, roll: s.roll, name: s.name },
      message: `${s.roll} is already in ${t.room_number} (${t.block_code}).`,
    });
  }

  // Capacity guard on target room (count students currently assigned to it).
  const occupancy = await query<{ live: number }>(
    `SELECT COUNT(*)::int AS live
     FROM public.student_details sd
     JOIN public.hostel_buildings hb ON hb.code = sd.hostel_block
     JOIN public.hostel_rooms r ON r.room_number = sd.room_number AND r.building_id = hb.id
     WHERE hb.code = $1 AND r.id = $2`,
    [block, t.room_id],
    ctx,
  );
  const live = occupancy.rows[0]?.live ?? 0;
  if (live >= t.bed_capacity) {
    return fail(
      "ROOM_FULL",
      `${t.room_number} (${t.block_code}) is full (${live}/${t.bed_capacity}). Choose another room or block.`,
      409,
    );
  }

  // Assign: move student out of any previous room automatically.
  const oldRoomNumber = s.room_number;
  await query(
    `UPDATE public.student_details SET room_number = $1 WHERE user_id = $2`,
    [t.room_number, s.user_id],
    ctx,
  );

  // Recompute maintained occupancy counts for affected rooms in this block.
  const roomIds = [t.room_id];
  if (oldRoomNumber) {
    const oldRoom = await query<{ room_id: string }>(
      `SELECT r.id::text AS room_id
       FROM public.hostel_rooms r
       JOIN public.hostel_buildings hb ON hb.id = r.building_id
       WHERE hb.code = $1 AND r.room_number = $2 AND r.status = 'active'
       LIMIT 1`,
      [block, oldRoomNumber],
      ctx,
    );
    if (oldRoom.rows.length && oldRoom.rows[0].room_id !== t.room_id) {
      roomIds.push(oldRoom.rows[0].room_id);
    }
  }

  await query(
    `UPDATE public.hostel_rooms hr
     SET current_occupancy = sub.cnt
     FROM (
       SELECT r.id AS room_id, COUNT(sd.id)::int AS cnt
       FROM public.hostel_rooms r
       JOIN public.hostel_buildings hb ON hb.id = r.building_id
       LEFT JOIN public.student_details sd ON sd.room_number = r.room_number AND sd.hostel_block = hb.code
       WHERE hb.code = $1 AND r.id = ANY($2::uuid[])
       GROUP BY r.id
     ) sub
     WHERE hr.id = sub.room_id`,
    [block, roomIds],
    ctx,
  );

  return ok({
    block: t.block_code,
    room: t.room_number,
    student: { user_id: s.user_id, roll: s.roll, name: s.name },
    message: oldRoomNumber
      ? `Moved ${s.roll} to ${t.room_number} (${t.block_code}).`
      : `Assigned ${s.roll} to ${t.room_number} (${t.block_code}).`,
  });
}

export const POST = withMutationGuard(handlePost);
