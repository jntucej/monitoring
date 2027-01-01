"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { TerminalHeartbeatStrip } from "@/components/monitoring/TerminalHeartbeatStrip";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";
import { BiometricUbdaPanel } from "@/components/biometric/BiometricUbdaPanel";

export default function SupervisorGatesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Live Gate Wall" subtitle="Gate throughput + H0201 heartbeat strip" />
      <GateMonitorConsole role="supervisor" />
      <TerminalHeartbeatStrip />
      <div className="mt-4 rounded-lg border border-border bg-bg-surface p-4">
        <BiometricUbdaPanel />
      </div>
    </div>
  );
}
