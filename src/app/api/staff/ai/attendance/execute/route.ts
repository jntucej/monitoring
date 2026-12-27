import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { startExecution, completeExecution } from "@/lib/staff/mission";
import type { AuthContext } from "@/lib/authContext";

interface ExecuteBody { changeSetId: string; }

export const POST = withApiChain(async (req: NextRequest, ctx: ApiChainContext) => {
  const auth = ctx.auth;
  let body: ExecuteBody;
  try { body = await req.json(); } catch { return fail("INVALID_JSON", "Invalid request body.", 400); }
  if (!body.changeSetId) return fail("MISSING_CHANGE_SET_ID", "changeSetId is required.", 400);

  const { rows: missionRows } = await query<{ id: string; staff_id: string; status: string; change_set_id: string | null; extracted_data: Record<string, unknown> }>(
    `SELECT id, staff_id, status, change_set_id::text, extracted_data FROM public.staff_missions WHERE change_set_id = $1::uuid`,
    [body.changeSetId],
  );
  if (missionRows.length === 0) return fail("NOT_FOUND", "Mission not found for change set.", 404);
  const mission = missionRows[0];
  if (mission.staff_id !== auth.userId) return fail("FORBIDDEN", "Mission does not belong to you.", 403);
  if (mission.status !== "CONFIRMED") return fail("NOT_CONFIRMED", "Mission must be confirmed before execution.", 409);

  await startExecution({ missionId: mission.id, txRef: "pending", auth });

  const data = mission.extracted_data ?? {};
  const operation = data.operation as string;

  try {
    let result: Record<string, unknown>;
    if (operation === "check_in" || operation === "check_out") {
      const endpoint = operation === "check_in" ? "/api/staff/attendance/check-in" : "/api/staff/attendance/check-out";
      const res = await fetch(new URL(endpoint, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": auth.userId },
        body: JSON.stringify(data),
      });
      result = await res.json();
      if (!res.ok) throw new Error((result as any)?.error ?? "Execution failed");
    } else {
      const res = await fetch(new URL("/api/staff/attendance/missed-scan", process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"), {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": auth.userId },
        body: JSON.stringify(data),
      });
      result = await res.json();
      if (!res.ok) throw new Error((result as any)?.error ?? "Execution failed");
    }

    await completeExecution({ missionId: mission.id, verified: true, auth });
    return ok({ executed: true, result });
  } catch (err) {
    await completeExecution({ missionId: mission.id, verified: false, failureInfo: { error: err instanceof Error ? err.message : String(err) }, auth });
    return fail("EXECUTION_FAILED", err instanceof Error ? err.message : String(err), 500);
  }
}, {
  route: "/api/staff/ai/attendance/execute",
  auth: "user",
  requiredRole: ["staff", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "staff-ai-attendance-execute", maxRequests: 30 },
});