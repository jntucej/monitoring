import { errMsg } from "@/lib/err-msg";
import { withApiChain } from "@/lib/api-chain";
import { NextRequest, NextResponse } from "next/server";
import { getAllGatesLive } from "@/lib/db";
import { query } from "@/lib/postgres";

/**
 * A gate counts as "online" only when it is configured active AND had a real
 * scan within the last 5 minutes. Configured-active alone is NOT a live signal
 * (that's how unassigned gates previously showed "online").
 *
 * All reads use the server-side Postgres pool (no RLS bypass). The
 * Supabase service client was replaced in this rewrite (audit finding G-03).
 */
const ONLINE_WINDOW_MS = 5 * 60 * 1000;

type MovementLogRow = {
  id: string;
  gate_id: string;
  direction: string | null;
  scan_type: string | null;
  operator_id: string | null;
  operator_name: string | null;
  timestamp: string;
};

type OperatorRow = {
  id: string;
  name: string | null;
  email: string | null;
  unique_id: string | null;
  role: string;
  gate_id: string | null;
  status: string;
};

type RecentLogRow = {
  gate_id: string;
  operator_id: string | null;
  operator_name: string | null;
  timestamp: string;
};

async function handleGet(_req: NextRequest) {
  try {
    const now = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const windowStartIso = new Date(now - ONLINE_WINDOW_MS).toISOString();

    // All three reads fire concurrently against the Postgres pool.
    const [logsRes, opsRes, recentRes] = await Promise.all([
      query<MovementLogRow>(
        `SELECT id, gate_id, direction, scan_type, operator_id, operator_name, timestamp::text
           FROM movement_logs
          WHERE timestamp >= $1::timestamptz
          ORDER BY timestamp ASC`,
        [todayStart.toISOString()],
      ),
      query<OperatorRow>(
        `SELECT id, name, email, unique_id, role, gate_id, status
           FROM users
          WHERE role = 'operator'`,
      ),
      query<RecentLogRow>(
        `SELECT gate_id, operator_id, operator_name, timestamp::text
           FROM movement_logs
          WHERE timestamp >= $1::timestamptz
          ORDER BY timestamp ASC`,
        [windowStartIso],
      ),
    ]);

    const logs = logsRes.rows ?? [];
    const operators = opsRes.rows ?? [];
    const recentLogs = recentRes.rows ?? [];

    // Real assignment map: gate_id -> operators actually assigned to it.
    const assignedByGate: Record<string, OperatorRow[]> = {};
    for (const op of operators) {
      const gid = op.gate_id;
      if (!gid) continue;
      (assignedByGate[gid] ||= []).push(op);
    }

    // Last activity in window per gate + the operator who performed it.
    const lastInWindowByGate: Record<
      string,
      { at: string; operatorId: string | null; operatorName: string | null }
    > = {};
    for (const l of recentLogs) {
      const gid = l.gate_id;
      if (!gid) continue;
      const ts = String(l.timestamp);
      const prev = lastInWindowByGate[gid];
      if (!prev || ts > prev.at) {
        lastInWindowByGate[gid] = {
          at: ts,
          operatorId: l.operator_id ?? null,
          operatorName: l.operator_name ?? null,
        };
      }
    }

    const allGates = await getAllGatesLive();
    const devices = allGates.map((gate) => {
      const gateLogs = logs.filter((l) => l.gate_id === gate.id);
      const entriesToday = gateLogs.filter((l) => {
        const dir = String(l.direction || l.scan_type || "").toUpperCase();
        return dir === "IN" || dir === "ENTRY";
      }).length;
      const exitsToday = gateLogs.filter((l) => {
        const dir = String(l.direction || l.scan_type || "").toUpperCase();
        return dir === "OUT" || dir === "EXIT";
      }).length;
      const lastLog = [...gateLogs].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      )[0];

      const gateOps = assignedByGate[gate.id] || [];
      const lastInWindow = lastInWindowByGate[gate.id];

      // Online only if the gate is configured active AND was scanned within
      // the window. Unassigned or configured-inactive gates read as offline.
      const isOnline = gate.isActive === true && !!lastInWindow;
      const status: "online" | "offline" | "maintenance" =
        gate.isActive === false ? "maintenance" : isOnline ? "online" : "offline";

      // Attribute the last in-window scan to the operator who actually did it.
      let lastOperator: {
        id: string | null;
        name: string;
        email: string;
        role: string;
        attributed: boolean;
        at: string;
      } | null = null;
      if (lastInWindow) {
        const usedOperator = lastInWindow.operatorName || lastInWindow.operatorId;
        lastOperator = usedOperator
          ? {
              id: lastInWindow.operatorId,
              name: String(usedOperator),
              email: "",
              role: "operator",
              attributed: true,
              at: lastInWindow.at,
            }
          : gateOps[0]
          ? {
              id: gateOps[0].id,
              name: gateOps[0].name || gateOps[0].email || "Assigned operator",
              email: gateOps[0].email || "",
              role: gateOps[0].role || "operator",
              attributed: false,
              at: lastInWindow.at,
            }
          : null;
      }

      // Relative last-activity label instead of the old hardcoded "Just now".
      let lastActiveLabel = "No activity today";
      if (lastLog) {
        const diffMs = now - new Date(lastLog.timestamp).getTime();
        if (diffMs < 60_000) lastActiveLabel = "Just now";
        else if (diffMs < 5 * 60_000) lastActiveLabel = `~${Math.round(diffMs / 60_000)} min ago`;
        else if (diffMs < 60 * 60_000) lastActiveLabel = `${Math.round(diffMs / 60_000)} min ago`;
        else lastActiveLabel = `${Math.round(diffMs / (60 * 60_000))} hr ago`;
      }

      return {
        id: gate.id,
        name: gate.name,
        location: gate.location,
        gateCode: gate.gateCode || "GATE",
        status,
        isOnline,
        scannedRecently: !!lastInWindow,
        onlineWindowMs: ONLINE_WINDOW_MS,
        lastOperator,
        assignedOperators: gateOps.map((op) => ({
          id: op.id,
          name: op.name || op.email || "Unnamed operator",
          email: op.email || "",
          role: op.role || "operator",
        })),
        lastScanTime: lastLog ? lastLog.timestamp : null,
        totalScansToday: gateLogs.length,
        entriesToday,
        exitsToday,
        lastActive: lastActiveLabel,
        uptime: gate.isActive ? (isOnline ? 100 : 0) : 0,
      };
    });

    return NextResponse.json({ success: true, devices });
  } catch (error) {
    console.error("Error fetching gate device telemetry:", error);
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: errMsg(error) || "Failed to fetch gate telemetry" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/gate/devices",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "gate_devices", maxRequests: 60 },
});
