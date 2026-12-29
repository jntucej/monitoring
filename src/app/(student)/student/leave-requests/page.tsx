"use client";

/**
 * /student/leave-requests — your leave requests and history.
 * Consumes GET /api/student/leave.
 */
import { StudentLeaveRequests } from "@/components/student/StudentLeaveRequests";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

export default function LeaveRequestsPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Leave Requests</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your leave requests and their approval status"
        contextLabel="Leave Requests"
        statusSummary="Each request shows type, date range, status, reason, and decision timestamp."
        why="Leave requests route to your mentor and wardens for approval before you can leave campus."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />
      <StudentLeaveRequests />
      <DrillDownNav links={[{ href: "/student/dashboard", label: "Home" }]} />
    </div>
  );
}
