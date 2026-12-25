import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";

/**
 * POST /api/admin/imports/students/commit
 *
 * Commits VALID + WARNING rows from a staged import_batch to
 * public.users + class_rosters. ERROR rows remain quarantined in
 * import_batch_rows (not rolled back). One atomic transaction.
 *
 * Closed-loop hardening: EVERY per-row quarantine path emits a
 * `domain_outbox` `IMPORT_QUARANTINED` event so the relay + audit trail
 * can trace which row failed, not just the batch-level count:
 *   - MISSING_EMAIL      row has no usable email/roll
 *   - DUPLICATE_USER     unique_id already exists (skipped_duplicate)
 *   - AUTO_GROUP_FAILED  section binding could not resolve
 *   - ROW_COMMIT_FAILED  the per-row insert itself threw
 * The batch-level payload carries `quarantined: summary.errors.length`.
 */

interface RowCommitSummary {
  committed: number;
  created: number;
  skipped_duplicate: number;
  errors: Array<{
    row_no: number;
    code: string;
    message: string;
  }>;
}

async function handleCommit(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));
    const batchCode: string = body.batchCode;
    if (!batchCode) {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "batchCode is required" } },
        { status: 400 }
      );
    }

    const batchRes = await query(
      `SELECT id, batch_code, status, total_rows, valid_rows, warning_rows, error_rows
       FROM public.import_batches WHERE batch_code = $1 LIMIT 1`,
      [batchCode]
    );
    if (batchRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "BATCH_NOT_FOUND", message: `No import batch with code ${batchCode}` } },
        { status: 404 }
      );
    }
    const batch = batchRes.rows[0];
    if (batch.status === "COMMITTED") {
      return NextResponse.json({
        success: true,
        data: { committed: 0, quarantined: 0, note: "Batch already committed (idempotent)" },
      });
    }

    // Run the commit + all outbox writes in ONE transaction so a failed row
    // neither commits half-batch nor publishes a successful event.
    const client = await (await import("@/lib/postgres")).getPostgresPool();
    const conn = await client.connect();
    let summary: RowCommitSummary;
    try {
      await conn.query("BEGIN");

      // Load VALID + WARNING rows
      const rowsRes = await conn.query(
        `SELECT id, row_no, raw_roll, raw_payload, validation_status, validation_errors
           FROM public.import_batch_rows
           WHERE batch_id = $1 AND validation_status IN ('VALID','WARNING')
           ORDER BY row_no`,
        [batch.id]
      );

      summary = { committed: 0, created: 0, skipped_duplicate: 0, errors: [] };

      for (const row of rowsRes.rows) {
        const payload = (row.raw_payload || {}) as any;
        const roll = (row.raw_roll || String(payload.ht_no || payload.roll || "")).trim();
        const email = String(payload.email || "").trim();

        // ── MISSING_EMAIL quarantine path ────────────────────────────
        if (!roll || !email) {
          summary.errors.push({
            row_no: row.row_no,
            code: "MISSING_EMAIL", message: `Row ${row.row_no} has no usable roll or email`,
          });
          await conn.query(
            `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
             VALUES ($1, $2, $3)`,
            [
              "IMPORT_QUARANTINED",
              JSON.stringify({ batchCode, row_no: row.row_no, reason: "MISSING_EMAIL" }),
              `cej.stu.quarantine.${batchCode}.${row.row_no}.missing_email`,
            ]
          );
          continue;
        }

        let userId: string | null = null;
        try {
          // ── DUPLICATE_USER quarantine path ─────────────────────────
          const exists = await conn.query(
            `SELECT id FROM public.users WHERE unique_id = $1 LIMIT 1`,
            [roll]
          );

          if (exists.rows.length > 0) {
            userId = exists.rows[0].id;
            summary.skipped_duplicate++;
            await conn.query(
              `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
               VALUES ($1, $2, $3)`,
              [
                "IMPORT_QUARANTINED",
                JSON.stringify({
                  batchCode, row_no: row.row_no,
                  reason: "DUPLICATE_USER", existing_user_id: userId,
                }),
                `cej.stu.quarantine.${batchCode}.${row.row_no}.duplicate`,
              ]
            );
            continue;
          }

          const insUser = await conn.query(
            `INSERT INTO public.users
               (unique_id, name, email, phone, role, status, auth_provider)
             VALUES ($1::text, $2::text, $3::text, $4, 'student', 'ACTIVE', 'email')
             ON CONFLICT (unique_id) DO NOTHING
             RETURNING id`,
            [roll, payload.name || "", email, payload.phone || null]
          );
          userId = insUser.rows[0]?.id ?? null;
          if (!userId) {
            summary.skipped_duplicate++;
            await conn.query(
              `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
               VALUES ($1, $2, $3)`,
              [
                "IMPORT_QUARANTINED",
                JSON.stringify({ batchCode, row_no: row.row_no, reason: "DUPLICATE_USER" }),
                `cej.stu.quarantine.${batchCode}.${row.row_no}.duplicate_on_conflict`,
              ]
            );
            continue;
          }
          summary.created++;
        } catch (err) {
          // ── ROW_COMMIT_FAILED quarantine path ─────────────────────
          const msg = err instanceof Error ? err.message : String(err);
          summary.errors.push({
            row_no: row.row_no,
            code: "ROW_COMMIT_FAILED", message: msg,
          });
          await conn.query(
            `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
             VALUES ($1, $2, $3)`,
            [
              "IMPORT_QUARANTINED",
              JSON.stringify({
                batchCode, row_no: row.row_no,
                reason: "ROW_COMMIT_FAILED", message: msg,
              }),
              `cej.stu.quarantine.${batchCode}.${row.row_no}.commit_failed`,
            ]
          );
          continue;
        }

        // Bind to class_rosters if section resolved
        const sectionCode = payload.section;
        if (sectionCode) {
          const secRes = await conn.query(
            `SELECT section_id FROM public.class_sections
             WHERE section_name = $1 AND is_active = TRUE
             LIMIT 1`,
            [sectionCode]
          );
          if (secRes.rows.length > 0) {
            await conn.query(
              `INSERT INTO public.class_rosters
                 (section_id, student_id, source, imported_batch_id)
               VALUES ($1, $2, 'IMPORT', $3)
               ON CONFLICT (section_id, student_id, enrolled_at) DO NOTHING`,
              [secRes.rows[0].section_id, userId, batch.id]
            );
          } else {
            // ── AUTO_GROUP_FAILED quarantine path ───────────────────
            summary.errors.push({
              row_no: row.row_no,
              code: "AUTO_GROUP_FAILED",
              message: `Section "${sectionCode}" could not be resolved to an active class section`,
            });
            await conn.query(
              `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
               VALUES ($1, $2, $3)`,
              [
                "IMPORT_QUARANTINED",
                JSON.stringify({
                  batchCode, row_no: row.row_no,
                  reason: "AUTO_GROUP_FAILED", section: sectionCode, user_id: userId,
                }),
                `cej.stu.quarantine.${batchCode}.${row.row_no}.auto_group`,
              ]
            );
          }
        }

        summary.committed++;
      }

      // Mark batch committed
      await conn.query(
        `UPDATE public.import_batches SET status = 'COMMITTED', committed_at = now() WHERE id = $1`,
        [batch.id]
      );

      // Batch-level outbox event; payload carries the live quarantined count
      // (summary.errors.length) so the relay sees exactly how many rows failed.
      await conn.query(
        `INSERT INTO public.domain_outbox (event_type, payload, idempotency_key)
         VALUES ($1, $2, $3)`,
        [
          "STUDENT_IMPORT_COMMITTED",
          JSON.stringify({
            batchCode,
            total: batch.total_rows,
            valid: batch.valid_rows,
            warning: batch.warning_rows,
            committed: summary.committed,
            created: summary.created,
            quarantined: summary.errors.length,
            quarantined_rows: summary.errors,
          }),
          `cej.stu.commit.${batchCode}`,
        ]
      );

      await conn.query("COMMIT");
    } catch (txErr) {
      await conn.query("ROLLBACK").catch(() => {});
      throw txErr;
    } finally {
      conn.release();
    }

    return NextResponse.json({
      success: true,
      data: {
        batchCode,
        committed: summary.committed,
        created: summary.created,
        skipped_duplicate: summary.skipped_duplicate,
        quarantined: summary.errors.length,
        quarantined_rows: summary.errors,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handleCommit, {
  requiredRole: ["sysadmin", "admin", "hod"],
});
