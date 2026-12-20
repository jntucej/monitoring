import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAdminMutation } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { randomUUID } from "node:crypto";
import { autoGroupRegistration } from "@/server/services/autonomous/course-registration";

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
  sectionGrouped: number;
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

  const summary: CommitSummary = { committed: 0, sectionGrouped: 0, skipped_duplicate: 0, errors: [] };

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
          // Emit a per-row quarantine outbox event so the relay can fan out
          // exactly which row failed (not just the batch-level count).
          await tx.query(
            `INSERT INTO public.domain_outbox (event_type, payload, status)
             VALUES ($1, $2, 'PENDING')`,
            ["IMPORT_QUARANTINED",
             JSON.stringify({
               batch_id: batchId,
               row_no: row.row_no,
               code: "MISSING_EMAIL",
               message: "valid row has no email; cannot upsert users",
             })]
          );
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
            // A duplicate user is quarantined (not an error) but we still emit
            // a per-row outbox event so the relay + audit trail can trace it.
            await tx.query(
              `INSERT INTO public.domain_outbox (event_type, payload, status)
               VALUES ($1, $2, 'PENDING')`,
              ["IMPORT_QUARANTINED",
               JSON.stringify({
                 batch_id: batchId,
                 row_no: row.row_no,
                 code: "DUPLICATE_USER",
                 email,
               })]
            );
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

          // 2b. Auto guardian linkage: if the import payload carries a
          //     parent email or mobile, upsert a guardian-role user and
          //     link it to student_details.guardian_id so the parent portal
          //     is reachable without a second manual step.
          const parentEmail = String(payload.parent_email ?? payload.guardian_email ?? "").trim().toLowerCase();
          const parentMobile = String(payload.parent_mobile ?? payload.guardian_mobile ?? "").trim();
          if (parentEmail || parentMobile) {
            try {
              // Look up or create the guardian user.
              const gQuery = parentEmail
                ? `SELECT id FROM public.users WHERE email = $1 LIMIT 1`
                : `SELECT id FROM public.users WHERE phone = $1 LIMIT 1`;
              const gParams = parentEmail ? [parentEmail] : [parentMobile];
              const gRes = await tx.query<{ id: string }>(gQuery, gParams);
              let guardianId: string | undefined = gRes.rows[0]?.id;

              if (!guardianId) {
                const gEmail = parentEmail || `guardian-${Date.now()}@local.invalid`;
                const gUpsert = await tx.query<{ id: string }>(
                  `INSERT INTO public.users (id, email, name, role, status, auth_provider)
                   VALUES ($1, $2, $3, 'guardian', 'ACTIVE', 'phone')
                   ON CONFLICT (email) DO UPDATE SET role = 'guardian'
                   RETURNING id`,
                  [randomUUID(), gEmail, `Guardian of ${name || roll}`]
                );
                guardianId = gUpsert.rows[0]?.id;
              }

              if (guardianId) {
                await tx.query(
                  `UPDATE public.student_details SET guardian_id = $2 WHERE user_id = $1`,
                  [userId, guardianId]
                );
                // Also update the users table link so the parent portal resolves.
                await tx.query(
                  `UPDATE public.users SET guardian_id = $2 WHERE id = $1 AND guardian_id IS DISTINCT FROM $2`,
                  [userId, guardianId]
                );
              }
            } catch (g) {
              // Guardian link failure quarantines only the link, not the student.
              summary.errors.push({
                row_no: row.row_no,
                code: "GUARDIAN_LINK_FAILED",
                message: g instanceof Error ? g.message : String(g),
              });
            }
          }

          summary.committed++;

          // Phase 3 — auto-group the committed student into their cohort
          // section (class_sections) so they appear on rosters/attendance.
          // Reuses the existing autoGroupRegistration service (ranks sections
          // by capacity + auto_split_on_overflow, upserts section_memberships,
          // emits STUDENT_AUTO_GROUPED via the same outbox tx). A mapping
          // failure quarantines only the section link, not the student.
          if (roll && row.derived_branch && row.derived_year) {
            try {
              const tenantId = "00000000-0000-0000-0000-000000000000";
              // The roll's derived branch (e.g. 'CC' from 25CC2A) may not equal
              // the institution's canonical section branch_code (e.g. 'CSE').
              // Resolve the ACTIVE section that this student should map into.
              // We rank sections by (matching branch) DESC so a raw-branch
              // match wins, else the most-recent academic year is used.
              // The branch/section mapping is BACKEND-CONFIGURED: read the
              // active branch_regulation_bindings row for this regulation.
              // The binding's assigned_sections + branch_code drive the
              // auto-grouping target — Admin edits the binding, the import
              // follows (zero code changes when the mapping changes). Fall
              // back to the class_sections lookup when no binding matches.
              const binding = await tx.query<{
                branch_code: string; assigned_sections: string[]; regulation_code: string;
              }>(
                `SELECT branch_code, assigned_sections, regulation_code
                   FROM public.branch_regulation_bindings
                  WHERE is_active
                    AND regulation_code = $1
                    AND branch_code = $2
                  ORDER BY updated_at DESC
                  LIMIT 1`,
                [typeof payload.regulation_code === "string" && payload.regulation_code ? payload.regulation_code : "JJR23", row.derived_branch]
              );
              // The binding names a target section (assigned_sections[0]).
              // Resolve that section's real academic_year / year / semester so
              // autoGroupRegistration's WHERE clause hits. If the binding
              // names a section by name, look it up in class_sections.
              const bindingSection = binding.rows[0];
              let sect: { branch_code: string; regulation_code: string; academic_year: string; year_of_study: number; semester_no: number } | undefined;
              if (bindingSection && bindingSection.assigned_sections?.[0]) {
                const secName = String(bindingSection.assigned_sections[0]);
                const secMatch = await tx.query<{
                  branch_code: string; regulation_code: string; academic_year: string;
                  year_of_study: number; semester_no: number;
                }>(
                  `SELECT branch_code, regulation_code, academic_year, year_of_study, semester_no
                     FROM public.class_sections
                    WHERE is_active AND (section_name = $1 OR section_id::text = $1)
                    LIMIT 1`,
                  [secName]
                );
                sect = secMatch.rows[0]
                  ? secMatch.rows[0]
                  : { branch_code: bindingSection.branch_code, regulation_code: bindingSection.regulation_code, academic_year: "2026-27", year_of_study: 2, semester_no: 3 };
              }
              // No binding → fall back to the active class_sections lookup.
              if (!sect) {
                sect = (await tx.query<{
                  branch_code: string; regulation_code: string; academic_year: string;
                  year_of_study: number; semester_no: number;
                }>(
                  `SELECT branch_code, regulation_code, academic_year, year_of_study, semester_no
                     FROM public.class_sections WHERE is_active
                     ORDER BY (branch_code = $1) DESC, academic_year DESC LIMIT 1`,
                  [row.derived_branch]
                )).rows[0];
              }
              const regulationCode: string =
                typeof payload.regulation_code === "string" && payload.regulation_code
                  ? payload.regulation_code
                  : (sect?.regulation_code ?? "JJR23");
              const academicYear: string =
                typeof payload.academic_year === "string" && payload.academic_year
                  ? payload.academic_year
                  : (sect?.academic_year ?? "2026-27");
              const branchCode: string =
                typeof payload.branch_code === "string" && payload.branch_code
                  ? payload.branch_code
                  : (sect?.branch_code ?? row.derived_branch);
              // Use the section's ACTUAL year_of_study/semester_no when the
              // caller didn't override (so the autoGroupRegistration WHERE
              // clause matches the real section, e.g. yr=2/sem=3).
              const yearOfStudy: number =
                typeof payload.year_of_study === "number"
                  ? payload.year_of_study
                  : (sect?.year_of_study ?? 1);
              const semesterNo: number =
                typeof payload.semester_no === "number"
                  ? payload.semester_no
                  : (sect?.semester_no ?? (yearOfStudy - 1) * 2 + 1);
              const grouped = await autoGroupRegistration(
                {
                  tenantId,
                  studentId: userId,
                  htNo: roll,
                  academicYear,
                  regulationCode,
                  branchCode,
                  yearOfStudy,
                  semesterNo,
                  courseOfferingIds: [], // enrollments are a separate submit step
                },
                tx
              );
              summary.sectionGrouped++;
              void grouped;
            } catch (g) {
              summary.errors.push({
                row_no: row.row_no,
                code: "AUTO_GROUP_FAILED",
                message: g instanceof Error ? g.message : String(g),
              });
              // The student committed; only the section link failed. Emit a
              // per-row quarantine event for the auto-group gap.
              await tx.query(
                `INSERT INTO public.domain_outbox (event_type, payload, status)
                 VALUES ($1, $2, 'PENDING')`,
                ["IMPORT_QUARANTINED",
                 JSON.stringify({
                   batch_id: batchId,
                   row_no: row.row_no,
                   code: "AUTO_GROUP_FAILED",
                   message: g instanceof Error ? g.message : String(g),
                 })]
              );
            }
          }
        } catch (e) {
          // A per-row constraint failure (NOT NULL, CHECK, FK) quarantines this
          // row — it does NOT abort the batch. Record the exact reason.
          const msg = e instanceof Error ? e.message : String(e);
          summary.errors.push({ row_no: row.row_no, code: "ROW_COMMIT_FAILED", message: msg });
          // Emit a per-row quarantine outbox event for the constraint failure.
          await tx.query(
            `INSERT INTO public.domain_outbox (event_type, payload, status)
             VALUES ($1, $2, 'PENDING')`,
            ["IMPORT_QUARANTINED",
             JSON.stringify({
               batch_id: batchId,
               row_no: row.row_no,
               code: "ROW_COMMIT_FAILED",
               message: msg,
             })]
          );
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
        section_grouped: summary.sectionGrouped,
        skipped_duplicate: summary.skipped_duplicate,
        quarantined: summary.errors.length,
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
