// Gate real-time payload types — neutral module (NOT mock data).
// Moved here from src/lib/mockData.ts so production code never imports a
// mock/fabricated-data module for its type definitions. The fabricated
// MockDataGenerator that used to live in mockData.ts has been removed; the
// live feed is sourced from /api/gate/stream (SSE) + GateMonitorWS.
export interface GateStatusChangePayload {
  gateId: string;
  status: "entry" | "exit" | "idle" | "warning";
  timestamp: number;
}

export interface AlertPayload {
  gateId: string;
  message: string;
  severity: "info" | "warning" | "critical";
  timestamp: number;
}
