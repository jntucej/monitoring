"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { UserAnalytics } from "@/components/admin/UserAnalytics";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function UserAnalyticsPage() {
  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-6">
      <ContextSituationBar
        roleLabel="Admin"
        purpose="Analyze user demographics, role distribution, and identity trends across campus."
        why="Detect dormant accounts, surface popular modules, and target onboarding for low engagement."
        contextLabel="User Demographics & Activity"
        statusPill="Live Directory"
        statusTone="info"
        statusSummary="Tracking user lifecycle, account activation rates, and cross-department enrollment trends."
        primaryAction={{ label: "User Directory", href: "/admin/users" }}
        secondaryActions={[
          { label: "Campus Analytics", href: "/admin/analytics" },
          { label: "Role Permissions", href: "/admin/roles" },
        ]}
      />
      <UserAnalytics />      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
