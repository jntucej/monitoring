import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageHeader } from "@/components/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { HostelAdminFallback } from "@/components/approver/HostelAdminFallback";
import { PermissionScopeHint } from "@/components/shared/PermissionScopeHint";
import { SmartCrossLinkChip } from "@/components/shared/SmartCrossLinkChip";

export default function HostelManagerAllocationPage() {
  return (
    <div className="p-4 space-y-4">
      <PageHeader title="Bed Allocation" subtitle="View hostel block capacity and resident assignments." />
      <ContextSituationBar
        roleLabel="Hostel Manager"
        purpose="Monitor block capacity and bed allocation status, and reconcile student resident assignments"
        why="Reviewing allocation capacity helps verify room assignments and spot discrepancies between enrolled residents and beds."
        contextLabel="Hostel Bed Allocation"
        statusSummary="Bed assignments are managed centrally by Campus Admin. Inspect live block occupancy and resident lists here."
        severity="info"
        primaryAction={{ label: "View Rooms & Occupancy", href: "/hostel-manager/rooms" }}
        secondaryActions={[
          { label: "View Residents", href: "/hostel-manager/residents" },
          { label: "Resource Management", href: "/hostel-manager/resource-management" },
        ]}
      />
      <PermissionScopeHint
        rule="Read-only for Hostel Manager: bed assignments are managed centrally by Campus Admin."
        tone="locked"
      />
      <div className="flex flex-wrap items-center gap-2">
        <SmartCrossLinkChip href="/hostel-manager/rooms" label="Inspect Rooms & Occupancy" tone="info" />
        <SmartCrossLinkChip href="/hostel-manager/residents" label="View Resident Roster" tone="info" />
      </div>
      <HostelAdminFallback
        feature="Bed allocation"
        reason="Bed assignments are made from the admin console. This page will show a grid once the allocation API is available."
        adminHref="/admin/students"
        adminLabel="Open student roster"
      />
    <DrillDownNav links={[
  { href: "/hostel-manager", label: "Approvals" },
  { href: "/hostel-manager/home", label: "Today" },
  { href: "/hostel-manager/complaints", label: "Complaints" },
  { href: "/hostel-manager/residents", label: "Residents" },
  { href: "/hostel-manager/rooms", label: "Rooms" }
]} />
</div>
  );
}
