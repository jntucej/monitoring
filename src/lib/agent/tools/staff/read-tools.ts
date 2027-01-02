// src/lib/agent/tools/staff/read-tools.ts
// Staff Role Intelligence — READ-ONLY, self-scoped to the authenticated
// staff member's own assignment, duties and requests.

import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";

type RO<T> =
  | { ok: true; data: T; source: { module: string; retrievedAt: string } }
  | {
      ok: false;
      reason: string;
      message: string;
      source: { module: string; retrievedAt: string };
    };

const source = (module: string) => ({
  module,
  retrievedAt: new Date().toISOString(),
});

function ok<T>(module: string, data: T): RO<T> {
  return { ok: true, data, source: source(module) };
}

function fail(module: string, reason: string, message: string): RO<never> {
  return { ok: false, reason, message, source: source(module) };
}

async function safeContext(
  auth: AuthContext,
): Promise<
  | { ok: true; ctx: Awaited<ReturnType<typeof resolveStaffContext>> }
  | { ok: false; outcome: RO<never> }
> {
  try {
    return { ok: true, ctx: await resolveStaffContext(auth) };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "CONTEXT_RESOLUTION_FAILURE";
    return {
      ok: false,
      outcome: fail(
        "staff.context",
        "CONTEXT_RESOLUTION_FAILURE",
        msg === "STAFF_NOT_FOUND"
          ? "STAFF_NOT_FOUND"
          : "Your staff context could not be resolved right now. Try again, or ask an administrator to verify your staff record.",
      ),
    };
  }
}

export async function getStaffContext(auth: AuthContext): Promise<RO<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return ok("staff.context", {
    staffId: ctx.staffId,
    name: ctx.staffName,
    departmentId: ctx.departmentId,
    departmentName: ctx.departmentName,
    workplaceId: ctx.workplaceId,
    workplaceName: ctx.workplaceName,
    reportingSupervisorId: ctx.reportingSupervisorId,
    reportingSupervisorName: ctx.reportingSupervisorName,
    shiftOrWorkingHours: ctx.shiftOrWorkingHours,
    permissions: ctx.permissions,
    attendanceState: ctx.attendanceState,
    unreadNotifications: ctx.unreadNotifications,
  });
}

export async function getStaffDashboard(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return ok("staff.dashboard", {
    identity: {
      staffId: ctx.staffId,
      name: ctx.staffName,
      department: ctx.departmentName ?? ctx.departmentId,
      workplace: ctx.workplaceName ?? ctx.workplaceId,
    },
    assignedDutyCount: ctx.assignedDuties.length,
    pendingRequests: ctx.pendingRequests,
    unacknowledgedCirculars: ctx.unacknowledgedCirculars.length,
    unreadNotifications: ctx.unreadNotifications,
    attendanceState: ctx.attendanceState,
    note: "Duties, requests and circulars are scoped to the signed-in staff member.",
  });
}

export async function getStaffPending(auth: AuthContext): Promise<RO<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return ok("staff.pending", {
    pendingRequests: ctx.pendingRequests,
    count: ctx.pendingRequests.length,
    note: "Only requests belonging to the signed-in staff member are listed.",
  });
}
