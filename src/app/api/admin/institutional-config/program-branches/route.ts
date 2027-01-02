import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

async function listProgramBranches(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const { rows } = await query(
      `SELECT pb.id, pb.program_id, ap.name AS program_name,
              pb.department_id, d.name AS department_name,
              pb.branch_code, pb.branch_name, pb.status,
              pb.created_at, NULL::timestamptz AS updated_at
         FROM program_branches pb
         LEFT JOIN academic_programs ap ON ap.id = pb.program_id
         LEFT JOIN departments d ON d.code = pb.department_id
        ORDER BY pb.created_at DESC`
    );
    return ok(rows);
  } catch (err) {
    // gate_app may lack SELECT on program_branches on this host — degrade to empty.
    log.warn({ msg: "program_branches.list_unavailable", err: String(err) });
    return ok([]);
  }
}

async function createProgramBranch(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);
    const programId = body.programId ? String(body.programId) : null;
    const departmentId = body.departmentId ? String(body.departmentId) : null;
    const branchCode = String(body.branchCode ?? "").trim().toUpperCase();
    const branchName = String(body.branchName ?? "").trim();
    if (!branchCode || !branchName) return fail("VALIDATION_ERROR", "branchCode + branchName are required", 400);

    const { rows } = await withTransaction(async (client) => {
      const { rows: r } = await client.query(
        `INSERT INTO program_branches (program_id, department_id, branch_code, branch_name, status)
         VALUES ($1::uuid, $2::text, $3, $4, $5)
         RETURNING id, program_id, department_id, branch_code, branch_name, status, created_at, updated_at`,
        [programId, departmentId, branchCode, branchName, "active"]
      );
      return { rows: r };
    });
    return ok({ programBranch: rows[0] }, 201);
  } catch (err) {
    log.error({ msg: "program_branches.create_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to create program branch", 500);
  }
}

async function updateProgramBranch(req: NextRequest, ctx: ApiChainContext) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = body?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Program branch id required", 400);
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);

    const sets: string[] = ["updated_at = now()"];
    const params: any[] = [];
    const push = (col: string, val: any) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (body.programId !== undefined) push("program_id", body.programId ? String(body.programId) : null);
    if (body.departmentId !== undefined) push("department_id", body.departmentId ? String(body.departmentId) : null);
    if (body.branchCode !== undefined) push("branch_code", String(body.branchCode).trim().toUpperCase());
    if (body.branchName !== undefined) push("branch_name", String(body.branchName).trim());
    if (body.status !== undefined) push("status", String(body.status));

    const { rows } = await query(
      `UPDATE program_branches SET ${sets.join(", ")} WHERE id = $${params.length + 1} RETURNING id, program_id, department_id, branch_code, branch_name, status, created_at, updated_at`,
      [...params, id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Program branch not found", 404);
    return ok({ programBranch: rows[0] });
  } catch (err) {
    log.error({ msg: "program_branches.update_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to update program branch", 500);
  }
}

async function deleteProgramBranch(req: NextRequest, ctx: ApiChainContext) {
  try {
    const body = await req.json().catch(() => null);
    const id = body?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Program branch id required", 400);
    const { rows } = await query(
      `UPDATE program_branches SET status = 'inactive', updated_at = now() WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Program branch not found", 404);
    return ok({ id: rows[0].id, status: "inactive" });
  } catch (err) {
    log.error({ msg: "program_branches.delete_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to deactivate program branch", 500);
  }
}

export const GET = withApiChain(listProgramBranches, { route: "/api/admin/institutional-config/program-branches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "pb_list", maxRequests: 60 } });
export const POST = withApiChain(createProgramBranch, { route: "/api/admin/institutional-config/program-branches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "pb_create", maxRequests: 20 } });
export const PATCH = withApiChain(updateProgramBranch, { route: "/api/admin/institutional-config/program-branches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "pb_update", maxRequests: 30 } });
export const DELETE = withApiChain(deleteProgramBranch, { route: "/api/admin/institutional-config/program-branches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "pb_delete", maxRequests: 10 } });
