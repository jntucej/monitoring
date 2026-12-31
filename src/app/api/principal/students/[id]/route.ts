// GET /api/principal/students/:id
// Per-student record for the Principal / Vice-Principal student profile.
//
// The generic /api/students/:roll route is admin/sysadmin-only and resolves
// by roll number; the professional profile route (/principal/students/:uuid)
// needs a UUID-keyed read for any professional role. This route is the
// minimal, null-tolerant contract: users + student_details + guardian, no
// PII beyond what the professional role already sees elsewhere.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface StudentRecordRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  unique_id: string | null;
  status: string;
  department_id: string | null;
  roll: string | null;
  year: number | null;
  section: string | null;
  batch: string | null;
  student_type: string | null;
  gender: string | null;
  hostel_block: string | null;
  room_number: string | null;
  hostel_curfew_time: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  const studentId = decodeURIComponent(segs[segs.length - 1] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) return fail("VALIDATION_ERROR", "studentId required", 400);

  const { rows } = await query<StudentRecordRow>(
    `SELECT u.id, u.name, u.email, u.phone, u.unique_id, u.status,
            u.department_id,
            sd.roll, sd.year, sd.section, sd.batch,
            sd.student_type, sd.gender,
            sd.hostel_block, sd.room_number, sd.hostel_curfew_time,
            g.name AS guardian_name, g.phone AS guardian_phone, g.email AS guardian_email
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
       LEFT JOIN public.users g ON g.id = sd.guardian_id
      WHERE u.id = $1::uuid
      LIMIT 1`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as StudentRecordRow[] }); });

  const r = rows[0];
  if (!r) return fail("NOT_FOUND", "Student not found", 404);

  return ok({
    id: r.id,
    name: r.name,
    roll: r.roll ?? r.unique_id ?? "",
    email: r.email,
    phone: r.phone ?? undefined,
    uniqueId: r.unique_id ?? undefined,
    department: r.department_id ?? null,
    year: r.year,
    section: r.section,
    batch: r.batch,
    status: r.status,
    studentDetails: {
      studentType: r.student_type ?? undefined,
      guardianName: r.guardian_name ?? undefined,
      guardianPhone: r.guardian_phone ?? undefined,
      guardianEmail: r.guardian_email ?? undefined,
      hostelBlock: r.hostel_block ?? undefined,
      roomNumber: r.room_number ?? undefined,
    },
    hostelBlock: r.hostel_block,
    roomNumber: r.room_number,
    gender: r.gender,
  });
}

export const GET = withApiChain(implGet, {
  route: "professional roles viewing a single student's profile record",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin", "hod", "dean", "supervisor"],
});
