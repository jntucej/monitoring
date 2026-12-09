// src/app/api/admin/allocation-windows/[id]/toggle/route.ts
// Admin: flip an allocation window between OPEN and CLOSED.
// The [id] segment is resolved from req.nextUrl.pathname.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import {
  toggleAllocationWindow,
} from "@/server/services/autonomous/curriculum-studio";

function idFromPath(req: NextRequest): string | null {
  // /api/admin/allocation-windows/<id>/toggle
  const m = req.nextUrl.pathname.match(/\/api\/admin\/allocation-windows\/([^/]+)\/toggle/);
  return m?.[1] ?? null;
}

async function implPatch(
  req: NextRequest,
  { auth }: { auth: AuthContext }
) {
  const windowId = idFromPath(req) ?? req.nextUrl.searchParams.get("windowId");
  if (!windowId) {
    return fail("VALIDATION", "window id not found in path or query", 400);
  }
  try {
    const result = await toggleAllocationWindow(windowId, auth.userId, auth.role);
    return ok(result);
  } catch (err) {
    if (err instanceof Error && err.message === "WINDOW_NOT_FOUND") {
      return fail("WINDOW_NOT_FOUND", "Allocation window not found", 404);
    }
    return fail("INTERNAL", err instanceof Error ? err.message : "Unknown error", 500);
  }
}

export const PATCH = withApiChain(implPatch, {
  route: "/api/admin/allocation-windows/:id/toggle",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});

