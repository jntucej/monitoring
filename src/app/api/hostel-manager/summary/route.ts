// src/app/api/hostel-manager/summary/route.ts
// Per-role summary feed for the hostel manager: open tickets at the
// hostel-manager-owned stages,
// broken down by hostel_scope.
/* eslint-disable @typescript-eslint/no-unused-vars */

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
  type HostelScope,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const ROLES: readonly Role[] = ["hostel_manager", "admin", "sysadmin"] as const;

/** Stages the hostel manager owns. */
const STAGES = ["hostel_manager"] as const;

interface RawTicket {
  ticket_number: string;
  workflow_type: string;
  status: string;
  sla_deadline: string | null;
  hostel_scope: string | null;
  student?:
    | {
        id?: string;
        name?: string | null;
        student_details?: {
          roll?: string | null;
          hostel_block?: string | null;
          gender?: string | null;
        } | null;
      }
    | null;
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const untrusted = requireTrustedHeaders(_req);
  if (untrusted) return untrusted;

  const db = getSupabaseServiceClient();

  // Block + gender scoping via the shared resolver: admin/sysadmin (and any
  // unassigned principal-class scope) see the whole feed; an assigned
  // hostel_manager sees only tickets whose student is in their block and
  // gender. Unassigned scoped callers see an empty feed (fail-closed).
  let scope: HostelScope | null = null;
  if (auth.role !== "admin" && auth.role !== "sysadmin") {
    scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      return NextResponse.json({
        success: true,
        data: {
          role: "hostel_manager",
          pendingCount: 0,
          pendingTickets: [],
          hostelScope: { boys: 0, girls: 0, unscoped: 0 },
          notes: "No hostel block/gender assigned — empty queue.",
        },
      });
    }
  }

  // Open tickets at the hostel-manager-owned stages, soonest SLA first.
  const { data, error } = await db
    .from("permission_requests")
    .select(
      "ticket_number, workflow_type, status, sla_deadline, created_at, hostel_scope, " +
        "student:requester_user_id(id, name, student_details(roll, hostel_block, gender))"
    )
    .in("current_stage", [...STAGES])
    .in("status", ["PENDING", "ESCALATED"])
    .order("sla_deadline", { ascending: true })
    .limit(20);

  if (error) {
    const { body, status } = err("DB_ERROR", error.message, 500);
    return NextResponse.json(body, { status });
  }

  let rows: RawTicket[] = (data ?? []).map(
    (r) => r as unknown as RawTicket,
  );
  if (scope) {
    rows = rows.filter((r) =>
      scopeAllowsStudent(scope, studentInfoFromDetails(r.student?.student_details)),
    );
  }

  const tickets = rows.map((r) => ({
    ticket_number: String(r.ticket_number ?? ""),
    workflow_type: String(r.workflow_type ?? ""),
    status: String(r.status ?? ""),
    sla_deadline: r.sla_deadline,
    student_name: r.student?.name ?? null,
  }));

  // Break the visible open set down by hostel_scope (boys / girls / unscoped).
  const hostelScope: Record<string, number> = { boys: 0, girls: 0, unscoped: 0 };
  for (const r of rows) {
    const key = r.hostel_scope === "boys" || r.hostel_scope === "girls" ? r.hostel_scope : "unscoped";
    hostelScope[key] += 1;
  }

  return NextResponse.json({
    success: true,
    data: {
      role: "hostel_manager",
      pendingCount: tickets.length,
      pendingTickets: tickets,
      hostelScope,
      notes:
        "Tickets at the hostel_manager stage, scoped to the caller's block + gender. " +
        "hostelScope counts the visible tickets by users.hostel_scope; 'unscoped' covers " +
        "tickets with no hostel_scope set.",
    },
  });
}

const readLimit: RateLimitConfig = { ...RATE_LIMITS.read, keyPrefix: "hostel_manager_summary" };

export const GET = withApiChain(handleGet, {
  route: "/api/hostel-manager/summary",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: readLimit,
});
