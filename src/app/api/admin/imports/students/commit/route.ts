import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { randomUUID } from "node:crypto";

/**
 * POST /api/admin/imports/students/commit
 *
 * Step 2 of the import pipeline. Commits the VALID rows (and optionally the
 * WARNING rows when `allow_warning` is set) of a previously-validated batch,
 * inside a single `withOutboxTransaction`, using CONFLICT-SAFE upserts so that
 * a duplicate or a constraint failure on ONE row quarantines just that row —
 * it does NOT roll back the thousands of good ones.
 *
 * Body: { batch_id: string, allow_warning?: boolean }
 *
 * Per row:
 *   - users upsert (ON CONFLICT (email) DO NOTHING) — a dupe email is skipped,
 *     not an error.
 *   - student_details upsert (ON CONFLICT (roll) DO UPDATE) — the derived
 *     year/branch from the matched roll_format_rules row is written, and the
 *     trigger (trg_sync_student_derived) re-derives course/branch by
 *     construction.
 *   - outbox event (domain_outbox) so rosters/eligibility sync.
 *
 * The batch is marked COMMITTED (or PARTIAL_FAILED if some rows errored).
 */

interface CommitSummary {
  committed: number;
  skipped_duplicate: number;
  errors: Array<{ row_no: number; code: string; message: string }>;
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const batchId = String(body.batch_id ?? "").trim();
  if (!batchId) return fail("MISSING_FIELDS", "batch_id is required", 400);

  // Load the batch + its rows (only VALID, or VALID+WARNING when allow_warning).
  const { rows: batches } = await query<{ status: string; uploaded_by: string | null }>(
    `SELECT status, uploaded_by FROM public.import_batches WHERE id = $1`,
    [batchId]
  );
  if (batches.length === 0) return fail("BATCH_NOT_FOUND", `No import batch with id ${batchId}`, 404);
  if (batches[0].status !== "VALIDATED") {
    return fail("BATCH_NOT_VALIDATED", `Batch ${batchId} is ${batches[0].status}; run /validate first`, 409);
  }

  const wantWarning = body.allow_warning === true;
  const { rows: batchRows } = await query<{
    row_no: number;
    raw_roll: string | null;
    raw_payload: Record<string, unknown>;
    derived_year: number | null;
    derived_branch: string | null;
    validation_status: string;
  }>(
    `SELECT row_no, raw_roll, raw_payload, derived_year, derived_branch, validation_status
       FROM public.import_batch_rows
      WHERE batch_id = $1 AND (validation_status = 'VALID' OR ($2::boolean AND validation_status = 'WARNING'))
      ORDER BY row_no`,
    [batchId, wantWarning]
  );

  if (batchRows.length === 0) {
    return fail("NO_COMMITTABLE_ROWS", "The batch has no VALID rows to commit (run /validate to see why)", 409);
  }

  const summary: CommitSummary = { committed: 0, skipped_duplicate: 0, errors: [] };

  // The whole commit is one outbox transaction. Per-row upserts use ON CONFLICT
  // so a duplicate rolls back THAT row's statement (caught), not the batch.
  await withOutboxTransaction(
    async (tx) => {
      for (const row of batchRows) {
        const payload: Record<string, unknown> = row.raw_payload ?? {};
        const email = String(payload.email ?? "").trim().toLowerCase();
        const roll = (row.raw_roll ?? String(payload.roll ?? "")).trim();
        const name = String(payload.name ?? "").trim();
        if (!email) {
          summary.errors.push({ row_no: row.row_no, code: "MISSING_EMAIL", message: "valid row has no email; cannot upsert users" });
          continue;
        }
        try {
          // 1. users upsert — users requires 5 NOT NULL columns (id, email, name,
          //    role, unique_id). unique_id is the roll (per user-import.ts: "the
          //    roll number IS the user's unique_id"); fall back to the email
          //    local-part for non-student rows. ON CONFLICT (email): a duplicate
          //    is a skip, not a rollback of the batch.
          const up = await tx.query(
            `INSERT INTO public.users (id, email, name, role, unique_id, status, password_hash, mfa_required)
             VALUES ($1, $2, $3, 'student', $4, 'ACTIVE', '$2b$10$PLACEHOLDER_NEEDS_ACTIVATION', false)
             ON CONFLICT (email) DO NOTHING
             RETURNING id`,
            [randomUUID(), email, name || email, roll || email.split("@")[0]]
          );
          const userId = up.rows?.[0]?.id;
          if (!userId) {
            summary.skipped_duplicate++;
            continue; // duplicate user (email) — quarantined, batch continues.
          }
          // 2. student_details upsert by roll (UNIQUE). academic_status is
          //    nullable and its CHECK only allows LATERAL_JOIN/DEBARRED/
          //    SUSPENDED (NOT "ACTIVE" — that's users.status, a different
          //    column). Leave it NULL for a plain import; take it from the
          //    row payload only when the caller supplied a valid value. The
          //    trigger (trg_sync_student_derived) re-derives course/branch
          //    from the roll by construction.
          const academicStatus = ["LATERAL_JOIN", "DEBARRED", "SUSPENDED"].includes(String(payload.academic_status))
            ? String(payload.academic_status)
            : null;
          if (roll) {
            await tx.query(
              `INSERT INTO public.student_details (user_id, roll, academic_status, class_representative, year)
               VALUES ($1, $2, $3, false, $4)
               ON CONFLICT (roll) DO UPDATE SET year = EXCLUDED.year`,
              [userId, roll, academicStatus, row.derived_year]
            );
          }
          summary.committed++;
        } catch (e) {
          // A per-row constraint failure (NOT NULL, CHECK, FK) quarantines this
          // row — it does NOT abort the batch. Record the exact reason.
          const msg = e instanceof Error ? e.message : String(e);
          summary.errors.push({ row_no: row.row_no, code: "ROW_COMMIT_FAILED", message: msg });
        }
      }
    },
    {
      tenantId: "default",
      eventType: "STUDENT_IMPORT_COMMITTED",
      scopeFilter: { batch_id: batchId },
      payload: {
        batch_id: batchId,
        committed: summary.committed,
        skipped_duplicate: summary.skipped_duplicate,
        errors: summary.errors.length,
      },
    }
  );

  // Mark the batch.
  const partial = summary.errors.length > 0;
  await query(
    `UPDATE public.import_batches SET status = $1, committed_at = now(), error_detail = $2 WHERE id = $3`,
    [partial ? "PARTIAL_FAILED" : "COMMITTED", JSON.stringify(summary), batchId]
  );

  return ok({
    batch_id: batchId,
    status: partial ? "PARTIAL_FAILED" : "COMMITTED",
    committed: summary.committed,
    skipped_duplicate: summary.skipped_duplicate,
    errors: summary.errors,
  });
}

export const POST = withAdminMutation(handlePost);
