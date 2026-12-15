// src/app/api/admin/departments/[id]/hod/route.ts
// POST   /api/admin/departments/:id/hod  — assign/clear the HOD of a department
// GET    /api/admin/departments/:id/hod  — current HOD of record
//
// Body (POST): { userId?: string, email?: string, clear?: boolean,
//                forceDepartment?: boolean, generateClasses?: boolean (default true) }
//   - userId or email identifies the user; they become role='hod' and the
//     employee_details(is_hod=true, department_id=<code>) holder.
//   - clear=true removes the is_hod flag (role/department left untouched).
//   - After assigning, classes implied by enrolled students are generated
//     (idempotent) unless generateClasses=false.
//
// Admin/sysadmin only (same scope as the departments console).

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { withTransaction } from "@/lib/postgres";
import {
  assignHod,
  clearHod,
  generateClassesForDepartment,
  hodOfDepartment,
  resolveDepartment,
} from "@/lib/department-chain";

function deptRefFromPath(req: NextRequest): string {
  const segs = new URL(req.url).pathname.split("/").filter(Boolean);
  // .../departments/<ref>/hod
  return decodeURIComponent(segs[segs.length - 2] ?? "");
}

export const GET = withApiChain(
  async (req: NextRequest, _ctx: { auth: AuthContext }) => {
    const ref = deptRefFromPath(req);
    const dept = await withTransaction((c) => resolveDepartment(c, ref), {
      currentUserId: _ctx.auth.userId,
      currentRole: _ctx.auth.role,
    });
    if (!dept) return fail("NOT_FOUND", `Department "${ref}" was not found.`, 404);
    const hods = await withTransaction((c) => hodOfDepartment(c, dept.code), {
      currentUserId: _ctx.auth.userId,
      currentRole: _ctx.auth.role,
    });
    return ok({ departmentId: dept.id, code: dept.code, hod: hods[0] ?? null, hods });
  },
  {
    route: "/api/admin/departments/:id/hod",
    auth: "user",
    requiredRole: ["sysadmin", "admin"],
    rateLimit: { keyPrefix: "dept_hod_get", maxRequests: 60 },
  },
);

export const POST = withMutationGuard(
  async (req: NextRequest, ctx: { auth: AuthContext }) => {
    const ref = deptRefFromPath(req);
    const body = (await req.json().catch(() => ({}))) as {
      userId?: string;
      email?: string;
      clear?: boolean;
      forceDepartment?: boolean;
      generateClasses?: boolean;
    };

    try {
      const result = await withTransaction(
        async (client) => {
          const dept = await resolveDepartment(client, ref);
          if (!dept) return { kind: "dept_not_found" as const };

          if (body.clear === true) {
            const cleared = await clearHod(client, dept.code);
            return { kind: "cleared" as const, dept, cleared };
          }

          let userId = body.userId?.trim() || null;
          if (!userId && body.email?.trim()) {
            const { rows } = await client.query<{ id: string }>(
              `SELECT id FROM public.users WHERE lower(email) = lower($1) AND deleted_at IS NULL LIMIT 1`,
              [body.email.trim()],
            );
            userId = rows[0]?.id ?? null;
          }
          if (!userId) return { kind: "user_required" as const, dept };

          let hod;
          try {
            hod = await assignHod(client, dept, userId, { forceDepartment: body.forceDepartment === true });
          } catch (e) {
            if (e instanceof Error && e.message === "USER_NOT_FOUND") {
              return { kind: "user_not_found" as const, dept };
            }
            throw e;
          }

          const gen =
            body.generateClasses === false
              ? { generated: [], skipped: [] }
              : await generateClassesForDepartment(client, dept);

          return { kind: "assigned" as const, dept, hod, gen };
        },
        { currentUserId: ctx.auth.userId, currentRole: ctx.auth.role },
      );

      if (result.kind === "dept_not_found")
        return fail("NOT_FOUND", `Department "${ref}" was not found.`, 404);
      if (result.kind === "user_required")
        return fail("VALIDATION_ERROR", "userId or email is required (or clear=true).", 400);
      if (result.kind === "user_not_found")
        return fail("NOT_FOUND", "User not found.", 404);
      if (result.kind === "cleared")
        return ok({ departmentId: result.dept.id, code: result.dept.code, cleared: result.cleared, hod: null });

      const createdCount = result.gen.generated.filter((g) => g.created).length;
      return ok({
        departmentId: result.dept.id,
        code: result.dept.code,
        hod: result.hod,
        classes: {
          total: result.gen.generated.length,
          created: createdCount,
          existing: result.gen.generated.length - createdCount,
          skipped: result.gen.skipped,
        },
      });
    } catch (err) {
      console.error("departments HOD POST error:", err);
      return fail("INTERNAL_ERROR", "Failed to assign HOD.", 500);
    }
  },
  { requiredRole: ["sysadmin", "admin"] },
);
