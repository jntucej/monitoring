// GET /api/principal/students/:id/requests
// Per-student requests + decisions + complaints, aggregated for the
// principal's student profile. All reads, null-tolerant.

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

export interface StudentRequestRow {
  id: string;
  ticket_number: string;
  workflow_type: string;
  status: string;
  reason: string | null;
  created_at: string;
  updated_at: string;
  decision_no: string | null;
  decision_reason: string | null;
  decision_timestamp: string | null;
}

export interface StudentComplaintRow {
  id: string;
  title: string;
  status: string;
  created_at: string;
}

async function implGet(req: NextRequest, _ctx: ApiChainContext<unknown, AuthContext>) {
  const segs = req.nextUrl.pathname.split("/").filter(Boolean);
  const studentId = decodeURIComponent(segs[segs.length - 1] ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(studentId)) return fail("VALIDATION_ERROR", "studentId required", 400);

  // 1) Permissions/requests raised BY this student
  const [reqRes, complaintRes] = await Promise.all([
    query<StudentRequestRow>(
      `SELECT p.id, p.ticket_number, p.workflow_type, p.status, p.reason,
              p.created_at, p.updated_at,
              d.decision_no, d.reason AS decision_reason, d.timestamp AS decision_timestamp
         FROM public.permissions p
         LEFT JOIN public.decisions d ON d.case_id = p.id
        WHERE p.student_user_id = $1::uuid
        ORDER BY p.created_at DESC
        LIMIT 50`,
      [studentId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as StudentRequestRow[] }); }),
    query<StudentComplaintRow>(
      `SELECT c.id, c.title, c.status, c.created_at
         FROM public.complaints c
        WHERE c.on_behalf_of_id = $1
        ORDER BY c.created_at DESC
        LIMIT 30`,
      [studentId],
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as StudentComplaintRow[] }); }),
  ]);

  return ok({
    requests: reqRes.rows,
    complaints: complaintRes.rows,
  });
}

export const GET = withApiChain(implGet, {
  route: "principal student profile — per-student request and complaint aggregation",
  requiredRole: ["principal", "vice_principal", "admin", "sysadmin"],
});
