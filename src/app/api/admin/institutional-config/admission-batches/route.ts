import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

async function listBatches(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const { rows } = await query(
      `SELECT ab.id, ab.name, ab.code, ab.academic_year_id,
              ay.code AS academic_year_name, ab.start_date, ab.end_date, ab.status,
              ab.created_at, ab.updated_at,
              (SELECT COUNT(*)::int FROM student_details sd WHERE sd.batch = ab.code) AS student_count
         FROM admission_batches ab
         LEFT JOIN academic_years ay ON ay.id = ab.academic_year_id
        ORDER BY ab.created_at DESC`
    );
    return ok(rows);
  } catch (err) {
    // gate_app may lack SELECT on admission_batches on this host — degrade to empty.
    log.warn({ msg: "admission_batches.list_unavailable", err: String(err) });
    return ok([]);
  }
}

async function createBatch(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);
    const name = String(body.name ?? "").trim();
    const code = String(body.code ?? "").trim().toUpperCase();
    if (!name || !code) return fail("VALIDATION_ERROR", "name + code are required", 400);

    const { rows } = await withTransaction(async (client) => {
      const { rows: r } = await client.query(
        `INSERT INTO admission_batches (name, code, academic_year_id, start_date, end_date, status, created_by)
         VALUES ($1, $2, $3::uuid, $4::date, $5::date, $6, $7)
         RETURNING id, name, code, academic_year_id, start_date, end_date, status, created_at, updated_at`,
        [
          name, code,
          body.academicYearId ? String(body.academicYearId) : null,
          body.startDate ? String(body.startDate) : null,
          body.endDate ? String(body.endDate) : null,
          String(body.status ?? "active"),
          auth.userId,
        ]
      );
      return { rows: r };
    });
    return ok({ batch: rows[0] }, 201);
  } catch (err) {
    log.error({ msg: "admission_batches.create_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to create admission batch", 500);
  }
}

async function updateBatch(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = body?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Batch id required", 400);
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);

    const sets: string[] = ["updated_at = now()"];
    const params: any[] = [];
    const push = (col: string, val: any) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (body.name !== undefined) push("name", String(body.name).trim());
    if (body.code !== undefined) push("code", String(body.code).trim().toUpperCase());
    if (body.academicYearId !== undefined) push("academic_year_id", body.academicYearId ? String(body.academicYearId) : null);
    if (body.startDate !== undefined) push("start_date", body.startDate ? String(body.startDate) : null);
    if (body.endDate !== undefined) push("end_date", body.endDate ? String(body.endDate) : null);
    if (body.status !== undefined) push("status", String(body.status));

    const { rows } = await query(
      `UPDATE admission_batches SET ${sets.join(", ")} WHERE id = $${params.length + 1} RETURNING id, name, code, academic_year_id, start_date, end_date, status, created_at, updated_at`,
      [...params, id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Admission batch not found", 404);
    return ok({ batch: rows[0] });
  } catch (err) {
    log.error({ msg: "admission_batches.update_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to update admission batch", 500);
  }
}

async function deleteBatch(req: NextRequest, ctx: ApiChainContext) {
  try {
    const body = await req.json().catch(() => null);
    const id = body?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Batch id required", 400);
    const { rows } = await query(
      `UPDATE admission_batches SET status = 'inactive', updated_at = now() WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Admission batch not found", 404);
    return ok({ id: rows[0].id, status: "inactive" });
  } catch (err) {
    log.error({ msg: "admission_batches.delete_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to deactivate admission batch", 500);
  }
}

export const GET = withApiChain(listBatches, { route: "/api/admin/institutional-config/admission-batches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "ab_list", maxRequests: 60 } });
export const POST = withApiChain(createBatch, { route: "/api/admin/institutional-config/admission-batches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "ab_create", maxRequests: 20 } });
export const PATCH = withApiChain(updateBatch, { route: "/api/admin/institutional-config/admission-batches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "ab_update", maxRequests: 30 } });
export const DELETE = withApiChain(deleteBatch, { route: "/api/admin/institutional-config/admission-batches", auth: "user", requiredRole: ["sysadmin", "admin"], rateLimit: { keyPrefix: "ab_delete", maxRequests: 10 } });
