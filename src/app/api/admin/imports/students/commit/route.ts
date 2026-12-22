import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/cej/outbox";

/**
 * POST /api/admin/imports/students/commit
 *
 * Commits VALID + WARNING rows from a staged import_batch to
 * public.users + class_rosters. ERROR rows remain quarantined in
 * import_batch_rows (not rolled back). One atomic transaction.
 *
 * Body: { batchCode: string }
 */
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
      return NextResponse.json(
        { success: true, data: { committed: 0, note: "Batch already committed (idempotent)" } }
      );
    }

    const commitRes = await withOutboxTransaction(
      async (client) => {
        // Load VALID + WARNING rows
        const rowsRes = await client.query(
          `SELECT id, row_no, raw_roll, raw_payload, validation_status, validation_errors
           FROM public.import_batch_rows
           WHERE batch_id = $1 AND validation_status IN ('VALID','WARNING')
           ORDER BY row_no`,
          [batch.id]
        );

        let committed = 0;
        const createdUserIds: string[] = [];

        for (const row of rowsRes.rows) {
          const payload = (row.raw_payload || {}) as any;
          const roll = row.raw_roll || String(payload.ht_no || payload.roll || "").trim();
          if (!roll) continue;

          // Check if user already exists (dedup on unique_id)
          const exists = await client.query(
            `SELECT id FROM public.users WHERE unique_id = $1 LIMIT 1`,
            [roll]
          );

          let userId: string;
          if (exists.rows.length > 0) {
            userId = exists.rows[0].id;
          } else {
            // Insert new user (unique_id is the dedup key; email required NOT NULL)
            const insUser = await client.query(
              `INSERT INTO public.users
                 (unique_id, name, email, phone, role, status, auth_provider)
               VALUES ($1::text, $2::text, $3::text, $4, 'student', 'ACTIVE', 'email')
               ON CONFLICT (unique_id) DO NOTHING
               RETURNING id`,
              [
                roll,
                payload.name || "",
                payload.email || `${roll.toLowerCase()}@cej.local`,
                payload.phone || null
              ]
            );
            userId = insUser.rows[0]?.id;
            if (!userId) continue;
            createdUserIds.push(userId);
          }

          // Bind to class_rosters if section resolved
          const sectionCode = payload.section;
          if (sectionCode) {
            const secRes = await client.query(
              `SELECT section_id FROM public.class_sections
               WHERE section_name = $1 AND is_active = TRUE
               LIMIT 1`,
              [sectionCode]
            );
            if (secRes.rows.length > 0) {
              await client.query(
                `INSERT INTO public.class_rosters
                   (section_id, student_id, source, imported_batch_id)
                 VALUES ($1, $2, 'IMPORT', $3)
                 ON CONFLICT (section_id, student_id, enrolled_at) DO NOTHING`,
                [secRes.rows[0].section_id, userId, batch.id]
              );
            }
          }

          committed++;
        }

        // Mark batch committed
        await client.query(
          `UPDATE public.import_batches SET status = 'COMMITTED', committed_at = now() WHERE id = $1`,
          [batch.id]
        );

        return { committed, createdUserIds };
      },
      [
        {
          idempotencyKey: `cej.stu.commit.${batchCode}`,
          source: "cej_imports",
          eventType: "CEJ_STUDENT_IMPORT_COMMITTED",
          entityRef: batchCode,
          payload: {
            batchCode,
            total: batch.total_rows,
            valid: batch.valid_rows,
            warning: batch.warning_rows,
            error: batch.error_rows, // quarantined
          },
          actorId: actor.userId,
          actorRole: actor.role,
        }
      ],
      { currentUserId: actor.userId }
    );

    const { data: commitData } = commitRes;

    return NextResponse.json({
      success: true,
      data: {
        batchCode,
        committed: commitData.committed,
        created: commitData.createdUserIds.length,
        quarantined: batch.error_rows,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withAuthorization(handleCommit, {
  requiredRole: ["sysadmin", "admin", "hod"],
});
