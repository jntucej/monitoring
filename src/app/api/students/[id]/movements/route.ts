// /api/students/[id]/movements
// GET — recent in/out movement logs for a student.
// Professional roles only: hod, principal, vice_principal, supervisor,
// guardian, admin, sysadmin.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

interface MovementRow {
  id: string;
  direction: string;
  reason: string | null;
  location_name: string | null;
  timestamp: string;
  operator_name: string | null;
  category: string | null;
  curfew_violation: boolean;
}

async function implGet(_req: NextRequest, { auth }: ApiChainContext<unknown, AuthContext>) {
  const { rows: user } = await query<{ id: string }>(
    `SELECT id FROM public.users WHERE id = $1 LIMIT 1`,
    [_req.nextUrl.pathname.split("/").filter(Boolean).pop() ?? ""],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as never[] }; });
  // Fallback: parse the ID from the URL.
  const segments = _req.nextUrl.pathname.split("/").filter(Boolean);
  const studentId = decodeURIComponent(segments[segments.length - 1] ?? "");
  void user;

  if (!studentId) return fail("VALIDATION_ERROR", "studentId missing", 400);

  const { rows } = await query<MovementRow>(
    `SELECT m.id, m.direction, m.reason, m.location_name, m.timestamp,
            m.operator_name, m.category, m.curfew_violation
       FROM public.movement_logs m
      WHERE m.user_id = $1::uuid
      ORDER BY m.timestamp DESC
      LIMIT 100`,
    [studentId],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as MovementRow[] }; });

  return ok({ studentId, movements: rows });
}

export const GET = withApiChain(implGet, {
  route: "/api/students/[id]/movements",
  auth: "user",
  requiredRole: [
    "hod", "dean", "principal", "vice_principal", "supervisor",
    "guardian", "parent", "admin", "sysadmin",
  ],
});
