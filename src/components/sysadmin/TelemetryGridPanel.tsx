"use client";

// src/components/sysadmin/TelemetryGridPanel.tsx
// Self-contained wrapper: feeds the presentational SysAdminTelemetryGrid with
// live data from useSysAdminTelemetry() so it can be embedded without a host
// that already has the telemetry state. Zero new endpoints.

import { SysAdminTelemetryGrid, useSysAdminTelemetry } from "@/components/sysadmin/SysAdminTelemetryGrid";

export function TelemetryGridPanel() {
  const { services, dbHealth, worker, jobs } = useSysAdminTelemetry();
  return (
    <SysAdminTelemetryGrid
      services={services}
      dbHealth={dbHealth}
      worker={worker}
      jobs={jobs}
    />
  );
}
