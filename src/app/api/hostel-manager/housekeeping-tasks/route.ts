// src/app/api/hostel-manager/housekeeping-tasks/route.ts
// Dedicated housekeeping-task feed for the hostel-manager console.
// Self-scoped via the shared resolver: an assigned hostel_manager sees open
// housekeeping tasks only for students in their block AND gender; unassigned
// callers get an empty set (fail-closed); admin/sysadmin see all.

import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit, type RateLimitConfig } from "@/lib/rate-limit";
import { RATE_LIMITS } from "@/config/app-constants";
import { requireTrustedHeaders } from "@/server/http/trusted-headers";
import { err } from "@/lib/api-response";
import { query } from "@/lib/postgres";
import {
  resolveHostelScope,
  scopeToStudentGender,
  type HostelScope,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const ROLES: readonly Role[] = ["hostel_manager", "admin", "sysadmin"] as const;

interface HousekeepingTask {
  ticket_number: string;
  description: string | null;
  priority: string | null;
  status: string;
  created_at: string | null;
}

async function handleGet(
  _req: NextRequest,
  { auth }: { auth: AuthContext }
): Promise<Response> {
  const untrusted = requireTrustedHeaders(_req);
  if (untrusted) return untrusted;

  const isAdmin = auth.role === "admin" || auth.role === "sysadmin";

  // Resolve the caller's block + gender scope. Fail closed when unassigned.
  let scope: HostelScope | null = null;
  if (!isAdmin) {
    scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      return NextResponse.json({
        success: true,
        data: [],
        total: 0,
        scope: "unassigned",
      });
    }
  }

  const block = scope?.block ?? null;
  const studentGender = scope ? scopeToStudentGender(scope.gender) : null;

  const params: unknown[] = [];
  const pushParam = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  // Open housekeeping tasks at the hostel_manager stage. workflow_type is
  // constrained to ('hostel','exam','memo','staff_leave') — 'housekeeping'
  // alone is not a legal value, so we filter on 'hostel'. Scoped callers see
  // only tasks whose student is in their block AND gender (fail-closed on
  // unknown block/gender), mirroring the shared resolver semantics.
  const where: string[] = [
    "workflow_type = 'hostel'",
    "status IN ('PENDING', 'ESCALATED')",
    "current_stage = 'hostel_manager'",
  ];
  if (block) {
    where.push(
      `EXISTS (SELECT 1 FROM public.student_details sd WHERE sd.user_id = requester_user_id AND sd.hostel_block = ${pushParam(block)})`,
    );
  }
  if (studentGender) {
    where.push(
      `EXISTS (SELECT 1 FROM public.student_details sd WHERE sd.user_id = requester_user_id AND sd.gender = ${pushParam(studentGender)})`,
    );
  }

  const { rows } = await query<HousekeepingTask & { hostel_scope: string | null }>(
    `SELECT ticket_number, description, priority, status, created_at, hostel_scope
       FROM public.permissions
      WHERE ${where.join(" AND ")}
      ORDER BY created_at DESC
      LIMIT 50`,
    params,
  );

  const tasks: HousekeepingTask[] = rows.map((r) => ({
    ticket_number: String(r.ticket_number ?? ""),
    description: r.description ?? null,
    priority: r.priority ?? null,
    status: String(r.status ?? "PENDING"),
    created_at: r.created_at ?? null,
  }));

  const scopeLabel = isAdmin
    ? "all"
    : scope
      ? scope.block ?? scope.gender
      : "unassigned";

  return NextResponse.json({
    success: true,
    data: tasks,
    total: tasks.length,
    scope: scopeLabel,
  });
}

const readLimit: RateLimitConfig = { ...RATE_LIMITS.read, keyPrefix: "hostel_manager_hk" };

export const GET = withApiChain(handleGet, {
  route: "/api/hostel-manager/housekeeping-tasks",
  auth: "user",
  requiredRole: [...ROLES],
  rateLimit: readLimit,
});
