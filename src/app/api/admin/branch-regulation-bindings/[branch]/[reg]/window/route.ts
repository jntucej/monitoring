// src/app/api/admin/branch-regulation-bindings/[branch]/[reg]/window/route.ts
// GET /api/admin/branch-regulation-bindings/[branch]/[reg]/window
// Admin/sysadmin only. Returns binding window for a branch-regulation pair.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

function paramsFromPath(req: NextRequest): { branch: string; reg: string } | null {
  const m = req.nextUrl.pathname.match(
    /\/api\/admin\/branch-regulation-bindings\/([^/]+)\/([^/]+)\/window/
  );
  if (!m) return null;
  return { branch: m[1], reg: m[2] };
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const p = paramsFromPath(req);
    if (!p) {
      return fail("VALIDATION", "branch/reg not found in path", 400);
    }
    const { branch, reg } = p;
    const { rows } = await query(
      `SELECT * FROM public.branch_regulation_bindings
       WHERE branch_code = $1 AND regulation_code = $2`,
      [branch, reg]
    ).catch(() => ({ rows: [] }));

    return ok({
      binding: rows.length > 0 ? rows[0] : null,
      branch,
      regulation: reg,
    });
  } catch (err) {
    console.error("admin/branch-regulation-bindings/[branch]/[reg]/window GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load binding window.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
