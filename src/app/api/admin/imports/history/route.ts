// src/app/api/admin/imports/history/route.ts
//
// GET /api/admin/imports/history — READ-ONLY import batch history.
//
// Surfaces existing import_batches records (staff + admin-student validate/
// commit workflows) for authorized administrators. This is pure observability:
//
//   - GENUINELY READ-ONLY: only SELECT. No INSERT/UPDATE/DELETE, no status
//     repair, no cleanup, no lazy migration. Opening this never mutates data.
//   - PROVENANCE PRESERVED: import_batches and identity_import_batches are
//     DIFFERENT lifecycle contracts and are NOT merged. This route reads only
//     import_batches. The IAM identity_import_batches ledger has its own read
//     surface (/api/v1/identity/provisioning/imports) and is deliberately not
//     blended here.
//   - WORKFLOW DISTINGUISHED: batch_code prefixes (STAFF- / STU-) map to a
//     `workflow` label so the UI can show which pipeline produced a batch
//     without inferring it from the code.
//   - SAFE METADATA ONLY: returns batch-level metadata (code, status, counts,
//     timestamps, uploader). NEVER returns raw_payload / raw_roll (original CSV
//     PII) or error_detail (may carry internals). The SELECT does not request
//     those columns.
//   - BOUNDED: limit is clamped to [1,200] (default 50); offset >= 0. No
//     unbounded query.
//
// RBAC: admin/sysadmin only (matches the import_batches RLS admin policy and
// the existing admin import surfaces). Department isolation is inherent:
// import_batches has no department column; the RLS policy scopes non-admin
// access to uploaded_by = caller, and this route is admin-gated so it sees the
// admin-scoped set.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

type Ctx = { auth: AuthContext };

function lim(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("limit") ?? "50", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), 200) : 50;
}
function off(req: NextRequest): number {
  const n = parseInt(req.nextUrl.searchParams.get("offset") ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Map a batch_code prefix to its producing workflow. Unknown → "other". */
function workflowFor(batchCode: string | null): string {
  const code = String(batchCode ?? "");
  if (code.startsWith("STAFF-")) return "staff";
  if (code.startsWith("STU-")) return "student";
  return "other";
}

async function handleGet(req: NextRequest, _ctx: Ctx) {
  try {
    const limit = lim(req);
    const offset = off(req);
    const workflow = req.nextUrl.searchParams.get("workflow");

    // Validate the workflow filter against the known set (no free-text into SQL).
    let codeFilter: string | null = null;
    if (workflow === "staff") codeFilter = "STAFF-%";
    else if (workflow === "student") codeFilter = "STU-%";
    else if (workflow && workflow !== "all") {
      return fail("VALIDATION_ERROR", "workflow must be one of: staff, student, all", 400);
    }

    // Parameterized, bounded, read-only. Only safe metadata columns are
    // selected — raw_payload / raw_roll / error_detail are never requested.
    const params: unknown[] = [limit, offset];
    let where = "";
    if (codeFilter) {
      params.push(codeFilter);
      where = "WHERE batch_code LIKE $" + params.length;
    }

    // Total count (same workflow filter as the page) so the UI can show an
    // exact total instead of inferring "has next page". Bounded, read-only.
    const countParams: unknown[] = codeFilter ? [codeFilter] : [];
    const countWhere = codeFilter ? "WHERE batch_code LIKE $1" : "";
    const countRes = await query(
      `SELECT COUNT(*)::int AS total FROM public.import_batches ${countWhere}`,
      countParams,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    const { rows } = await query(
      `SELECT id, batch_code, uploaded_by, source_filename,
              total_rows, valid_rows, warning_rows, error_rows,
              status, created_at, committed_at
         FROM public.import_batches
         ${where}
        ORDER BY created_at DESC
        LIMIT $1 OFFSET $2`,
      params,
    );

    // Resolve uploader names with ONE batched lookup (WHERE id = ANY(...)) —
    // never per-row, so the query count is constant (count + page + this)
    // regardless of page size. No N+1.
    const uploaderIds = Array.from(
      new Set(
        rows
          .map((r: Record<string, unknown>) => r.uploaded_by)
          .filter((v): v is string => typeof v === "string" && v.length > 0),
      ),
    );
    const nameById = new Map<string, string>();
    if (uploaderIds.length > 0) {
      const usersRes = await query(
        `SELECT id, name FROM public.users WHERE id = ANY($1::uuid[])`,
        [uploaderIds],
      );
      for (const u of usersRes.rows as Array<{ id: string; name: string }>) {
        nameById.set(String(u.id), u.name);
      }
    }

    const batches = rows.map((r: Record<string, unknown>) => ({
      id: r.id,
      batch_code: r.batch_code,
      workflow: workflowFor(r.batch_code as string),
      uploaded_by: r.uploaded_by,
      uploaded_by_name:
        typeof r.uploaded_by === "string" ? nameById.get(r.uploaded_by) ?? null : null,
      source_filename: r.source_filename,
      total_rows: r.total_rows,
      valid_rows: r.valid_rows,
      warning_rows: r.warning_rows,
      error_rows: r.error_rows,
      status: r.status,
      created_at: r.created_at,
      committed_at: r.committed_at,
    }));

    return ok({ batches, total, limit, offset });
  } catch {
    // Generic error — never surface SQL, stack traces, or internal details.
    return fail("INTERNAL_ERROR", "Unable to load import history", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/admin/imports/history",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
  rateLimit: { keyPrefix: "admin-imports-history", maxRequests: 60, windowMs: 60_000 },
});
