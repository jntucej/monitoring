import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getPersonHistory, getParentChildren } from "@/lib/db";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

function getUniqueId(req: NextRequest): string {
  // Route path: /api/persons/[uniqueId]/history
  //   filter(Boolean) yields ["api","persons","<roll>","history"] → roll is index 2.
  const segments = req.nextUrl.pathname.split("/").filter(Boolean);
  return decodeURIComponent(segments[2] || "");
}

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  try {
    const uniqueId = getUniqueId(req);
    const authRole = auth.role;
    const isPrivileged = ["admin", "sysadmin", "operator"].includes(authRole);

    if (!isPrivileged) {
      // Self-scope check via Postgres (not the Supabase service client) so the
      // route works in pure-Postgres dev where the Supabase proxy is absent.
      const { rows: selfRows } = await query<{ unique_id: string | null }>(
        `SELECT unique_id FROM public.users WHERE id = $1::uuid LIMIT 1`,
        [auth.userId],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { unique_id: string | null }[] }; });
      const isOwn = selfRows[0]?.unique_id != null && selfRows[0].unique_id === uniqueId;
      let isGuardianOfStudent = false;

      if (!isOwn && (authRole === "parent" || authRole === "guardian")) {
        const children = await getParentChildren(auth.userId);
        isGuardianOfStudent = children.some(c => c.roll === uniqueId || c.id === uniqueId);
      }

      if (!isOwn && !isGuardianOfStudent) {
        return NextResponse.json(
          { success: false, error: { code: "FORBIDDEN", message: "You can only view your own history or your child's history." } },
          { status: 403 }
        );
      }
    }

    // getPersonHistory reads via the Supabase client (movement_logs). In
    // pure-Postgres dev the Supabase proxy is absent, so it returns [] even when
    // movement_logs has rows. Fall back to a direct Postgres query when the
    // Supabase path comes back empty, mapping to the same Scan[] shape.
    let history = await getPersonHistory(uniqueId);
    if (history.length === 0) {
      const { rows: mRows } = await query<{
        id: string; direction: string; reason: string | null;
        location_id: string; location_name: string | null;
        operator_id: string; operator_name: string | null;
        timestamp: string; is_manual: boolean; is_correction: boolean;
        original_log_id: string | null; user_id: string;
        unique_id: string | null; name: string | null; role: string | null;
      }>(
        `SELECT m.id::text, m.direction, m.reason,
                m.location_id::text, m.location_name, m.operator_id::text, m.operator_name,
                to_char(m.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS') AS timestamp,
                m.is_manual, m.is_correction, m.original_log_id::text, m.user_id::text,
                u.unique_id, u.name, u.role
           FROM public.movement_logs m
           JOIN public.users u ON u.id = m.user_id
          WHERE upper(u.unique_id) = upper($1)
          ORDER BY m.timestamp DESC
          LIMIT 200`,
        [uniqueId],
      ).catch(
        () =>
          ({
            rows: [] as {
              id: string; direction: string; reason: string | null;
              location_id: string; location_name: string | null;
              operator_id: string; operator_name: string | null;
              timestamp: string; is_manual: boolean; is_correction: boolean;
              original_log_id: string | null; user_id: string;
              unique_id: string | null; name: string | null; role: string | null;
            }[],
          }),
      );
      if (mRows.length > 0) {
        history = mRows.map((m) => ({
          id: m.id,
          roll: m.unique_id ?? "",
          uniqueId: m.unique_id ?? uniqueId,
          name: m.name ?? "",
          personType: m.role ?? "student",
          direction: m.direction as "IN" | "OUT",
          reason: m.reason ?? undefined,
          gateId: m.location_id,
          locationName: m.location_name ?? "Unknown gate",
          operatorId: m.operator_id,
          operatorName: m.operator_name ?? undefined,
          timestamp: m.timestamp,
          isManual: m.is_manual,
          isCorrection: m.is_correction,
          originalScanId: m.original_log_id ?? undefined,
          personId: m.user_id,
        })) as unknown as Awaited<ReturnType<typeof getPersonHistory>>;
      }
    }
    const limitParam = req.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Math.min(parseInt(limitParam, 10) || 20, 200) : 20;
    const trimmed = history.slice(0, limit);
    return NextResponse.json({ success: true, data: { history: trimmed } });
  } catch (err) {
    console.error("Persons history error:", err);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Internal server error" } },
      { status: 500 }
    );
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/persons/[uniqueId]/history",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "operator", "student", "faculty", "staff", "worker", "parent", "guardian", "principal", "supervisor"],
  rateLimit: { keyPrefix: "person_history", maxRequests: 60 },
});
