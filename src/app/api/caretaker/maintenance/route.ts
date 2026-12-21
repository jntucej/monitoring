// src/app/api/caretaker/maintenance/route.ts
// Dedicated maintenance-tickets endpoint for the caretaker sub-page.
//
// Returns pending/escalated permission requests at the caretaker stage,
// scoped to the caller's assigned hostel (or all for admin/sysadmin).
// The response shape matches what the caretaker/maintenance page destructures:
//   { success, data: { tickets: [...], total, summary }, total }
 

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getSupabaseServiceClient } from "@/lib/dbClient";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/config/app-constants";
import { requireTrustedHeaders } from "@/server/http/trusted-headers";
import { err } from "@/lib/api-response";
import {
  resolveHostelScope,
  scopeAllowsStudent,
  studentInfoFromDetails,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const ROLES: readonly Role[] = ["caretaker", "admin", "sysadmin"] as const;

const emptyResponse = (): Response =>
  NextResponse.json({
    success: true,
    data: {
      tickets: [],
      total: 0,
      summary: { pending: 0, escalated: 0, resolvedToday: 0 },
    },
    total: 0,
  });

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const untrusted = requireTrustedHeaders(req);
  if (untrusted) return untrusted;

  const db = getSupabaseServiceClient();
  const isAdmin = auth.role === "admin" || auth.role === "sysadmin";

  // Block + gender scope via the shared resolver: admin/sysadmin see all
  // tickets at the caretaker stage; a scoped caretaker sees only tickets
  // whose student is in their block AND gender (fail-closed when either is
  // unknown).
  let scope: Awaited<ReturnType<typeof resolveHostelScope>> | null = null;
  if (!isAdmin) {
    scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      // Caretaker with no block/gender assignment — return an empty queue.
      return emptyResponse();
    }
  }

  // Fetch open/escalated tickets at the caretaker stage.
  const { data, error } = await db
    .from("permission_requests")
    .select(
      "ticket_number, workflow_type, status, sla_deadline, created_at, " +
        "requester_user_id, current_stage, " +
        "student:requester_user_id(id, name, student_details(roll, hostel_block, gender))"
    )
    .in("current_stage", ["caretaker"])
    .in("status", ["PENDING", "ESCALATED"])
    .order("sla_deadline", { ascending: true })
    .limit(100);

  if (error) {
    const { body, status } = err("DB_ERROR", error.message, 500);
    return NextResponse.json(body, { status });
  }

  type RawRow = Record<string, unknown> & {
    ticket_number?: string;
    workflow_type?: string;
    status?: string;
    sla_deadline?: string | null;
    created_at?: string;
    requester_user_id?: string;
    current_stage?: string;
    student?:
      | {
          id?: string;
          name?: string | null;
          student_details?: { roll?: string | null; hostel_block?: string | null; gender?: string | null } | null;
        }
      | null
      | undefined;
  };

  const allRows = (data ?? []) as unknown as RawRow[];

  // Apply block + gender filter for non-admin callers. Fail closed: a
  // ticket is visible only when its student's block AND gender match the
  // caller's scope (unknown block/gender on the student is hidden).
  const filtered = scope
    ? allRows.filter((r) => {
        const details = (r.student as RawRow["student"])?.student_details;
        return scopeAllowsStudent(scope, studentInfoFromDetails(details));
      })
    : allRows;

  const tickets = filtered.map((r) => {
    const student = r.student;
    return {
      ticketNumber: String(r.ticket_number ?? ""),
      workflowType: String(r.workflow_type ?? ""),
      status: String(r.status ?? ""),
      slaDeadline: (r.sla_deadline as string | null) ?? null,
      createdAt: (r.created_at as string | null) ?? null,
      currentStage: String(r.current_stage ?? ""),
      studentName: student?.name ?? null,
      studentRoll: student?.student_details?.roll ?? null,
      hostelBlock: student?.student_details?.hostel_block ?? null,
    };
  });

  const pending = tickets.filter((t) => t.status === "PENDING").length;
  const escalated = tickets.filter((t) => t.status === "ESCALATED").length;

  return NextResponse.json({
    success: true,
    data: {
      tickets,
      total: tickets.length,
      summary: {
        pending,
        escalated,
        resolvedToday: 0,
      },
      assignedHostel: scope?.block ?? null,
    },
    total: tickets.length,
  });
}

const readLimit: RateLimitConfig = { ...RATE_LIMITS.read, keyPrefix: "caretaker_maintenance" };

export const GET = withApiChain(handleGet, {
  route: "/api/caretaker/maintenance",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: readLimit,
});
