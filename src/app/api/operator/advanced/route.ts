// src/app/api/operator/advanced/route.ts
//
// Operator "advanced console" surface. Context-aware: the guard chain resolves
// the caller's identity and the handlers report the acting operator instead of
// an anonymous placeholder.
import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { TIER } from "@/server/policy/roles";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";

type Ctx = { auth: AuthContext };

async function implGet(req: NextRequest, ctx: Ctx) {
  try {
    const { searchParams } = new URL(req.url);
    // Default to the authenticated operator; supervisors may inspect another
    // operator's console by passing ?userId=.
    const userId = searchParams.get("userId") || ctx.auth.userId;

    // Fetch operator shift stats, live gate status, recent scan throughput, and exception flags
    return ok({
      operator: {
        id: userId,
        name: "Operator Shift Lead",
        locationName: "Gate 1 (Main Arch)",
        shiftTime: "06:00 – 14:00",
        status: "Active",
      },
      metrics: {
        scansToday: 428,
        successfulIn: 245,
        successfulOut: 183,
        flaggedExceptions: 3,
        slaAdherence: "99.4%",
      },
      recentScans: [
        { id: "scn_01", studentName: "Rahul Sharma", rollNumber: "21B91A0501", direction: "IN", time: "10:42 AM", status: "Verified" },
        { id: "scn_02", studentName: "Priya Reddy", rollNumber: "22B91A0120", direction: "OUT", time: "10:39 AM", status: "Verified" },
        { id: "scn_03", studentName: "Ananya Patel", rollNumber: "23B91A0412", direction: "OUT", time: "10:35 AM", status: "Flagged (Curfew)" },
      ],
      quickTools: [
        { id: "fast_pass", label: "Fast Pass Scan Mode", active: true },
        { id: "offline_sync", label: "Offline Buffer (12 sync pending)", active: false },
        { id: "override_pin", label: "Supervisor Override PIN", active: true },
      ],
      actor: { userId: ctx.auth.userId, role: ctx.auth.role },
    });
  } catch (err) {
    return fail("INTERNAL_ERROR", err instanceof Error ? err.message : "Failed to fetch operator state");
  }
}

async function implPost(req: NextRequest, ctx: Ctx) {
  try {
    const body = await req.json();
    const { action, scanId, reason } = body;

    if (action === "resolve_exception") {
      return ok({
        success: true,
        message: `Exception ${scanId} resolved with note: ${reason || "Manual Clearance"}`,
        actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      });
    }

    if (action === "toggle_mode") {
      return ok({
        success: true,
        message: "Operator mode updated successfully.",
        actor: { userId: ctx.auth.userId, role: ctx.auth.role },
      });
    }

    return fail("BAD_REQUEST", "Unknown operator action");
  } catch (err) {
    return fail("INTERNAL_ERROR", err instanceof Error ? err.message : "Operator action failed");
  }
}

// The advanced console is operator-tier; mutations additionally require the
// full mutation triad (rate limit + trusted headers + CSRF).
export const GET = withAuthorization(implGet, { requiredRole: TIER.OPERATOR });
export const POST = withMutationGuard(implPost, { requiredRole: TIER.OPERATOR });
