// src/app/api/admin/branches/[code]/assignment-mode/route.ts
// Admin: toggle a branch's curriculum-assignment mode (AUTO <-> MANUAL).

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

function codeFromPath(req: NextRequest): string | null {
  const m = req.nextUrl.pathname.match(/\/api\/admin\/branches\/([^/]+)\/assignment-mode/);
  return m?.[1]?.toUpperCase() ?? null;
}

async function implPatch(req: NextRequest, { auth }: { auth: AuthContext }) {
  const code = codeFromPath(req);
  if (!code) return fail("VALIDATION", "branch code not found in path", 400);

  try {
    await withOutboxTransaction(
      async (tx) => {
        const row = await tx.query<{ assignment_mode: string }>(
          `SELECT assignment_mode FROM public.academic_branches WHERE code = $1`,
          [code]
        );
        if (row.rows.length === 0) return { code, assignmentMode: null };
        const next = row.rows[0].assignment_mode === "AUTO" ? "MANUAL" : "AUTO";
        await tx.query(
          `UPDATE public.academic_branches
              SET assignment_mode = $2, updated_at = NOW()
            WHERE code = $1`,
          [code, next]
        );
        return { code, assignmentMode: next };
      },
      {
        tenantId: "00000000-0000-0000-0000-000000000000",
        eventType: "BRANCH_ASSIGNMENT_MODE_TOGGLED",
        payload: { code },
      },
      undefined,
      {
        tenantId: "00000000-0000-0000-0000-000000000000",
        actorId: auth.userId,
        actorRole: auth.role,
        actionKey: "admin.branch.toggle_assignment_mode",
        payloadSnapshot: { code },
      }
    );
    await bumpCatalogCache();
    return ok({ code, status: "toggled" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === "BRANCH_NOT_FOUND") {
      return fail("NOT_FOUND", `No branch with code ${code}`, 404);
    }
    if (msg.includes("row-level security") || msg.includes("42501")) {
      return fail("RLS_WRITE_BLOCKED", "Assignment mode could not be persisted (row-level security write blocked).", 503);
    }
    return fail("INTERNAL_ERROR", msg, 500);
  }
}

export const PATCH = withApiChain(implPatch, {
  route: "/api/admin/branches/:code/assignment-mode",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
