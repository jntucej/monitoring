"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { TerminalHeartbeatStrip } from "@/components/monitoring/TerminalHeartbeatStrip";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";

export default function SupervisorGatesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Live Gate Wall" subtitle="Gate throughput + H0201 heartbeat strip" />
      <GateMonitorConsole role="supervisor" />
      <TerminalHeartbeatStrip />
    </div>
  );
}
