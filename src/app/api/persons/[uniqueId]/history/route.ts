import { NextRequest, NextResponse } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { getPersonHistory, getParentChildren } from "@/lib/db";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import type { AuthContext } from "@/lib/authContext";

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
      ).catch(() => ({ rows: [] as { unique_id: string | null }[] }));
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

    const history = await getPersonHistory(uniqueId);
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
