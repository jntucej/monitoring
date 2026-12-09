// src/app/api/admin/branch-regulation-bindings/[branchCode]/[regulationCode]/window/route.ts
// Admin: toggle the allocation-window status on a branch<->regulation binding.
// DRAFT <-> OPEN <-> CLOSED.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

function extractCodes(req: NextRequest): { branch: string; reg: string } | null {
  const m = req.nextUrl.pathname.match(
    /\/api\/admin\/branch-regulation-bindings\/([^/]+)\/([^/]+)\/window/
  );
  if (!m) return null;
  return { branch: m[1].toUpperCase(), reg: m[2].toUpperCase() };
}

const NEXT: Record<string, "DRAFT" | "OPEN" | "CLOSED"> = {
  DRAFT: "OPEN",
  OPEN: "CLOSED",
  CLOSED: "OPEN",
};

async function implPatch(req: NextRequest, { auth }: { auth: AuthContext }) {
  const codes = extractCodes(req);
  if (!codes) return fail("VALIDATION", "branch/regulation codes not found in path", 400);

  let nextStatus = "CLOSED";
  let bindingFound = true;
  await withOutboxTransaction(
    async (tx) => {
      const row = await tx.query<{ allocation_window_status: string }>(
        `SELECT allocation_window_status
           FROM public.branch_regulation_bindings
          WHERE branch_code = $1 AND regulation_code = $2`,
        [codes.branch, codes.reg]
      );
      if (row.rows.length === 0) {
        bindingFound = false;
        throw new Error("BINDING_NOT_FOUND");
      }
      nextStatus = NEXT[row.rows[0].allocation_window_status] ?? "CLOSED";
      await tx.query(
        `UPDATE public.branch_regulation_bindings
            SET allocation_window_status = $3, updated_at = NOW()
          WHERE branch_code = $1 AND regulation_code = $2`,
        [codes.branch, codes.reg, nextStatus]
      );
      return { branch: codes.branch, reg: codes.reg, nextStatus };
    },
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      eventType: "BINDING_WINDOW_TOGGLED",
      payload: { branch: codes.branch, regulation: codes.reg, status: nextStatus },
    },
    undefined,
    {
      tenantId: "00000000-0000-0000-0000-000000000000",
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: "admin.binding.toggle_window",
      payloadSnapshot: { branch: codes.branch, regulation: codes.reg },
    }
  ).catch((err) => {
    if (err instanceof Error && err.message === "BINDING_NOT_FOUND") {
      return fail("BINDING_NOT_FOUND", "Binding not found", 404);
    }
    throw err;
  });
  if (!bindingFound) return fail("BINDING_NOT_FOUND", "Binding not found", 404);
  await bumpCatalogCache();
  return ok({
    branch: codes.branch,
    regulation: codes.reg,
    allocationWindowStatus: nextStatus,
  });
}

export const PATCH = withApiChain(implPatch, {
  route: "/api/admin/branch-regulation-bindings/:branch/:reg/window",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
