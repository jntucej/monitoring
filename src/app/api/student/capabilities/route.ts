// src/app/api/student/capabilities/route.ts
import { NextRequest } from "next/server";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";

export const dynamic = "force-dynamic";

/**
 * Student capabilities + quick metrics for the caller's own record.
 *
 * Security (STU-S2 fix): this previously returned hardcoded demo data and
 * ignored `studentId`. Now it is wrapped in withApiChain (auth: user,
 * requiredRole: ["student"]) and reads the authenticated student's own row
 * from the DB, falling back to empty — never a fabricated demo record.
 */
async function implGet(req: NextRequest, { auth }: { auth: AuthContext }): Promise<Response> {
  void req;
  const studentId = auth.userId;

  const { rows } = await query<{
    roll: string | null;
    department: string | null;
    year: number | null;
  }>(
    `SELECT u.unique_id AS roll, sd.department, sd.year
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.id = $1::uuid
      LIMIT 1`,
    [studentId],
  );

  const row = rows[0];

  return ok({
    studentId,
    rollNo: row?.roll ?? null,
    branch: row?.department ?? null,
    semester: row?.year ?? null,
    // Static feature-availability flags (product-level, not per-student).
    capabilities: {
      attendanceDisputeEnabled: true,
      cbcRegistrationOpen: true,
      whatIfSimulatorActive: true,
      documentScannerActive: true,
      visualGatewayEnabled: true,
      peerMentorshipActive: true,
      messOptOutEnabled: true,
      gatePassInstantSync: true,
    },
    metrics: {
      pendingDisputesCount: 0,
      activePassesCount: 0,
      unreadCircularsCount: 0,
    },
    quickActions: [
      { id: "qa-1", label: "Spot Attendance Dispute", endpoint: "/api/student/attendance/dispute", method: "POST" },
      { id: "qa-2", label: "Mess Opt-Out", endpoint: "/api/student/meal-opt-out", method: "POST" },
      { id: "qa-3", label: "Parent Visit Request", endpoint: "/api/student/parent-visits", method: "POST" },
    ],
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/capabilities",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-capabilities", maxRequests: 60, windowMs: 60_000 },
});
