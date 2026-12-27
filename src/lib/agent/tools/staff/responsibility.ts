import type { AuthContext } from "@/lib/authContext";
import { resolveStaffContext } from "@/lib/staff/context-resolver";

export async function getStaffResponsibilitySummary(auth: AuthContext, _args: Record<string, unknown>) {
  try {
    const ctx = await resolveStaffContext(auth);
    return {
      ok: true,
      data: {
        staffName: ctx.staffName,
        attendanceState: ctx.attendanceState,
        assignedDuties: ctx.assignedDuties,
        pendingRequests: ctx.pendingRequests,
        unacknowledgedCirculars: ctx.unacknowledgedCirculars,
        unreadNotifications: ctx.unreadNotifications,
        workplaceName: ctx.workplaceName,
        shiftOrWorkingHours: ctx.shiftOrWorkingHours,
      },
    };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}