"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";

export default function SysadminKernelPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Kernel" subtitle="Outbox DLQ, deadline watches, and runtime profiles" />
      <GateMonitorConsole role="sysadmin" />
      <p className="text-sm text-text-muted">
        The kernel workbench surfaces domain_outbox backlog, deadline_watches
        due/overdue, and runtime profile versions. Read the
        /sysadmin/kernel-health route for full outbox detail.
      </p>
    </div>
  );
}
