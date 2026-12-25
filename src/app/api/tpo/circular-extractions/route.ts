import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";

async function implGet(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const docId = req.nextUrl.searchParams.get("document_id");
  if (!docId) return fail("VALIDATION_ERROR", "document_id required", 400);
  const { rows } = await query(
    `SELECT id, document_id, raw_text, extracted_json, field_confidence, missing_fields, ambiguous_fields, contradictions, status, reviewed_by, reviewed_at, created_at::text
       FROM public.tpo_circular_extractions WHERE document_id = $1 ORDER BY created_at DESC`,
    [docId]
  );
  return ok({ extractions: rows });
}

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const { extraction_id, status, reviewed_json } = body || {};
  if (!extraction_id || !status) return fail("VALIDATION_ERROR", "extraction_id and status required", 400);
  if (!["REVIEWED", "APPROVED", "REJECTED"].includes(status)) return fail("VALIDATION_ERROR", "invalid status", 400);
  const ex = await query<{ id: string }>(`SELECT id FROM public.tpo_circular_extractions WHERE id = $1`, [extraction_id]);
  if (ex.rows.length === 0) return fail("NOT_FOUND", "extraction not found", 404);
  const params: unknown[] = [status, auth.userId];
  let sql = `UPDATE public.tpo_circular_extractions SET status = $1, reviewed_by = $2, reviewed_at = NOW()`;
  if (reviewed_json) {
    sql += `, extracted_json = $3`;
    params.push(JSON.stringify(reviewed_json));
  }
  sql += ` WHERE id = $4`;
  params.push(extraction_id);
  await query(sql, params);
  await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_circular_review", resource: "tpo_circular_extractions", resourceId: extraction_id, afterState: { status, reviewed_json } });
  return ok({ extraction_id, status });
}

export const GET = withApiChain(implGet, { route: "/api/tpo/circular-extractions", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-circ-get", maxRequests: 60, windowMs: 60_000 } });
export const POST = withApiChain(implPost, { route: "/api/tpo/circular-extractions", auth: "user", requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any, rateLimit: { keyPrefix: "tpo-circ-post", maxRequests: 20, windowMs: 60_000 } });
