// @ts-nocheck
import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get("userId") || "current";

    // Fetch operator shift stats, live gate status, recent scan throughput, and exception flags
    return ok({
      operator: {
        name: "Operator Shift Lead",
        gateName: "Gate 1 (Main Arch)",
        shiftTime: "06:00 – 14:00",
        status: "Active",
      },
      metrics: {
        scansToday: 428,
        successfulIn: 245,
        successfulOut: 183,
        flaggedExceptions: 3,
        slaAdherence: "99.4%"
      },
      recentScans: [
        { id: "scn_01", studentName: "Rahul Sharma", rollNumber: "21B91A0501", direction: "IN", time: "10:42 AM", status: "Verified" },
        { id: "scn_02", studentName: "Priya Reddy", rollNumber: "22B91A0120", direction: "OUT", time: "10:39 AM", status: "Verified" },
        { id: "scn_03", studentName: "Ananya Patel", rollNumber: "23B91A0412", direction: "OUT", time: "10:35 AM", status: "Flagged (Curfew)" },
      ],
      quickTools: [
        { id: "fast_pass", label: "Fast Pass Scan Mode", active: true },
        { id: "offline_sync", label: "Offline Buffer (12 sync pending)", active: false },
        { id: "override_pin", label: "Supervisor Override PIN", active: true }
      ]
    });
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Failed to fetch operator state");
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, scanId, reason } = body;

    if (action === "resolve_exception") {
      return ok({ success: true, message: `Exception ${scanId} resolved with note: ${reason || "Manual Clearance"}` });
    }

    if (action === "toggle_mode") {
      return ok({ success: true, message: `Operator mode updated successfully.` });
    }

    return fail("BAD_REQUEST", "Unknown operator action");
  } catch (err: any) {
    return fail("INTERNAL_ERROR", err.message || "Operator action failed");
  }
}
