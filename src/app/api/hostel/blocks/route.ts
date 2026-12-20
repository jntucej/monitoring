// src/app/api/hostel/blocks/route.ts
// GET  /api/hostel/blocks — occupancy summary per hostel block.
//      ?buildings=1 → list hostel_buildings (for the map / navigation UI).
// POST /api/hostel/blocks — upsert a hostel building/block (CRUD, admin lane).
//   Body: { code, name, gender?, total_floors?, curfew_time?, notes?, status? }
//   Upsert by code (ON CONFLICT).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const HOSTEL_ROLES: Role[] = [
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "principal",
  "admin",
  "sysadmin",
  "supervisor",
];

const WRITE_ROLES: Role[] = ["supervisor", "admin", "sysadmin", "hostel_manager"];

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const asBuildings = req.nextUrl.searchParams.get("buildings") === "1";

  // The buildings list is the map / navigation source: any authed reader may
  // see the physical block names (operational detail stays in the summary).
  if (asBuildings) {
    const { rows } = await query<{
      id: string; code: string; name: string; gender: string | null;
      total_floors: number | null; curfew_time: string | null; status: string;
    }>(
      `SELECT id, code, name, gender, total_floors, curfew_time, status
         FROM public.hostel_buildings
        WHERE lower(status) = 'active'
        ORDER BY code ASC`,
    );
    return ok({ buildings: rows });
  }

  // Blocks are operational hostel data: approvers/supervisors/admin.
  if (!HOSTEL_ROLES.includes(auth.role)) {
    return ok({ blocks: [] });
  }

  const { rows } = await query(
    `SELECT sd.hostel_block AS block,
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE co.current_status = 'IN') AS occupied
       FROM public.student_details sd
       LEFT JOIN public.campus_occupancy co ON co.user_id = sd.user_id
      WHERE sd.hostel_block IS NOT NULL
      GROUP BY sd.hostel_block
      ORDER BY sd.hostel_block`,
  );

  return ok({ blocks: rows });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!WRITE_ROLES.includes(auth.role)) {
    return fail("FORBIDDEN", "Hostel block write access requires supervisor/admin/sysadmin/hostel_manager", 403);
  }
  const csrfErr = assertCsrf(req);
  if (csrfErr) return csrfErr;

  const b = await req.json().catch(() => null);
  const code = String(b?.code ?? "").trim().toUpperCase();
  const name = String(b?.name ?? "").trim();
  // gender check constraint: 'male' | 'female' | 'mixed'
  const gender = ["male", "female", "mixed"].includes(String(b?.gender ?? "").toLowerCase())
    ? String(b.gender).toLowerCase()
    : "mixed";
  const totalFloors = Number.isFinite(Number(b?.total_floors)) ? Number(b.total_floors) : 4;
  const curfew = b?.curfew_time ? String(b.curfew_time).slice(0, 5) : null;
  const notes = b?.notes ? String(b.notes).slice(0, 500) : null;
  // status check constraint: 'active' | 'inactive' | 'maintenance'
  const status = ["active", "inactive", "maintenance"].includes(String(b?.status ?? "").toLowerCase())
    ? String(b.status).toLowerCase()
    : "active";

  if (!code || !name) {
    return fail("VALIDATION_ERROR", "code and name are required", 400);
  }

  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.hostel_buildings
       (code, name, gender, total_floors, curfew_time, notes, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (code) DO UPDATE SET
       name = EXCLUDED.name,
       gender = EXCLUDED.gender,
       total_floors = EXCLUDED.total_floors,
       curfew_time = EXCLUDED.curfew_time,
       notes = EXCLUDED.notes,
       status = EXCLUDED.status,
       updated_at = NOW()
     RETURNING id`,
    [code, name, gender, totalFloors, curfew, notes, status],
  );
  return ok({ buildingId: rows[0]?.id, code }, 201);
}

export const GET = withAuthorization(handleGet);
export const POST = withAuthorization(handlePost, {
  requiredRole: [...WRITE_ROLES],
});
