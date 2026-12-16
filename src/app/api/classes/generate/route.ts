// src/app/api/classes/generate/route.ts
// POST /api/classes/generate — generate classes from enrolled students.
//
// Body: { departmentId?: string }  (UUID, code, short_name, or numeric_code)
//   - With departmentId: generate that department's classes only.
//   - Without: generate for every department (backfill).
//
// One class per (department, year, section) found in student_details — the
// combos students actually sit in. Existing classes are kept (idempotent);
// junk years outside 1..8 are skipped and reported.
//
// Scope: admin/sysadmin = any department; HOD = own department only
// (departmentId omitted → own department).

import { NextRequest } from "next/server";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { withTransaction } from "@/lib/postgres";
import {
  generateClassesForDepartment,
  generateClassesForAllDepartments,
  resolveDepartment,
} from "@/lib/department-chain";
import { logAuditEvent } from "@/lib/audit";

export const POST = withMutationGuard(
  async (req: NextRequest, ctx: { auth: AuthContext }) => {
    const { auth } = ctx;
    const body = (await req.json().catch(() => ({}))) as { departmentId?: string };
    const ref = body.departmentId?.trim() || null;
    const isAdmin = auth.role === "admin" || auth.role === "sysadmin";

    try {
      const result = await withTransaction(
        async (client) => {
          if (ref) {
            const dept = await resolveDepartment(client, ref);
            if (!dept) return { kind: "dept_not_found" as const };
            // Scope-check BEFORE generating (same transaction).
            if (
              auth.role === "hod" &&
              dept.code !== auth.departmentId &&
              dept.id !== auth.departmentId
            ) {
              return { kind: "forbidden" as const };
            }
            const gen = await generateClassesForDepartment(client, dept);
            return { kind: "one" as const, dept, ...gen };
          }
          if (!isAdmin) {
            // HOD backfill = their own department only.
            const own = auth.departmentId;
            if (!own) return { kind: "no_scope" as const };
            const dept = await resolveDepartment(client, own);
            if (!dept) return { kind: "dept_not_found" as const };
            const gen = await generateClassesForDepartment(client, dept);
            return { kind: "one" as const, dept, ...gen };
          }
          const all = await generateClassesForAllDepartments(client);
          return { kind: "all" as const, departments: all };
        },
        { currentUserId: auth.userId, currentRole: auth.role },
      );

      if (result.kind === "dept_not_found")
        return fail("NOT_FOUND", `Department "${ref ?? auth.departmentId}" was not found.`, 404);
      if (result.kind === "forbidden")
        return fail("FORBIDDEN", "HOD may only generate classes within their own department.", 403);
      if (result.kind === "no_scope")
        return fail("FORBIDDEN", "HOD account has no department scope.", 403);

      if (result.kind === "one") {
        return ok({
          department: result.dept.code,
          total: result.generated.length,
          created: result.generated.filter((g) => g.created).length,
          existing: result.generated.filter((g) => !g.created).length,
          classes: result.generated,
          skipped: result.skipped,
        });
      }

      const totals = result.departments.reduce(
        (acc, d) => ({
          total: acc.total + d.generated.length,
          created: acc.created + d.generated.filter((g) => g.created).length,
          skipped: acc.skipped + d.skipped.length,
        }),
        { total: 0, created: 0, skipped: 0 },
      );
      await logAuditEvent({
      action: "CLASSES_GENERATED",
      userId: auth.userId,
      userName: auth.userId,
      userRole: auth.role,
      details: { ...totals, departmentId: ref ?? auth.departmentId ?? "ALL", departmentCount: result.departments.length },
    });
    return ok({ ...totals, departments: result.departments });
    } catch (err) {
      console.error("classes/generate POST error:", err);
      return fail("INTERNAL_ERROR", "Failed to generate classes.", 500);
    }
  },
  { requiredRole: ["hod", "admin", "sysadmin"] },
);
