"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { TerminalHeartbeatStrip } from "@/components/monitoring/TerminalHeartbeatStrip";

export default function OperatorPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Gate Kiosk & Muster Scan" subtitle="Zero-latency gate scanning + emergency muster check-in" />
      <TerminalHeartbeatStrip />
      <p className="text-sm text-text-muted">
        Mobile-first operator console. Scans ID cards / QR at the kiosk;
        during an active muster, switches to 1-tap SAFE / NEEDS_ASSISTANCE.
      </p>
    </div>
  );
}
