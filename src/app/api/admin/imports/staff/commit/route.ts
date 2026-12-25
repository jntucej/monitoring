import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { buildOnboardingCredentials } from "@/lib/cej/onboarding";

/**
 * POST /api/admin/imports/staff/commit
 *
 * Commits VALID + WARNING rows from a staged staff import_batch to:
 *   - users            (identity: unique_id, name, email, role, status)
 *   - user_roles       (secondary roles, when role differs from primary)
 *   - user_departments (department membership)
 *   - staff_profiles   (rich employee record; employee_code dedup key)
 *   - employee_details (minimal faculty/office record for teaching/office)
 *
 * ERROR rows stay quarantined in import_batch_rows (not rolled back, not
 * committed). One atomic outbox transaction. Idempotent on re-commit
 * (batch.status === COMMITTED → 200 no-op).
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
        {
          success: false,
          error: { code: "BATCH_NOT_FOUND", message: `No import batch with code ${batchCode}` },
        },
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
        const rowsRes = await client.query(
          `SELECT row_no, raw_roll, raw_payload, validation_status, validation_errors
           FROM public.import_batch_rows
           WHERE batch_id = $1 AND validation_status IN ('VALID','WARNING')
           ORDER BY row_no`,
          [batch.id]
        );

        let committed = 0;
        let skippedDup = 0;
        const newStaffIds: string[] = [];
        const generatedPasswords: Array<{ empCode: string; password: string; pin: string }> = [];
        const warnings: string[] = [];
        const reportRows: Array<{
          rowNo: number;
          code: string;
          name: string;
          email: string;
          role: string;
          staffCategory: string;
          department: string;
          employmentType: string;
          status: "COMMITTED" | "SKIPPED_DUPLICATE" | "LINKED_EXISTING_USER";
          errors: string[];
          warnings: string[];
          committed: boolean;
        }> = [];

        function pushReportRow(
          row: { row_no: number; validation_errors?: unknown },
          p: Record<string, any>,
          empCode: string,
          status: "COMMITTED" | "SKIPPED_DUPLICATE" | "LINKED_EXISTING_USER",
          committed: boolean,
          rowWarnings: string[] = []
        ) {
          reportRows.push({
            rowNo: row.row_no,
            code: empCode,
            name: String(p.full_name ?? ""),
            email: String(p.email ?? ""),
            role: String(p.role ?? ""),
            staffCategory: String(p.staff_category ?? ""),
            department: String(p.department ?? ""),
            employmentType: String(p.employment_type ?? ""),
            status,
            errors: [],
            warnings: rowWarnings,
            committed,
          });
        }

        for (const row of rowsRes.rows) {
          const p = (row.raw_payload || {}) as Record<string, any>;
          const empCode = String(p.emp_code ?? row.raw_roll ?? "").trim();
          if (!empCode) continue;

          // Idempotency: if a user with this unique_id already exists AND
          // staff_profiles already has that employee_code, skip (duplicate).
          const exUser = await client.query(
            `SELECT id FROM public.users WHERE unique_id = $1 LIMIT 1`,
            [empCode]
          );

          if (exUser.rows.length > 0) {
            const exStaff = await client.query(
              `SELECT 1 FROM public.staff_profiles WHERE employee_code = $1 LIMIT 1`,
              [empCode]
            );
            if (exStaff.rows.length > 0) {
              skippedDup++;
              const ve = row.validation_errors as { warnings?: string[] } | null;
              pushReportRow(row, p, empCode, "SKIPPED_DUPLICATE", false, ve?.warnings ?? []);
              continue;
            }
            // user exists but staff_profiles missing → link + create profile
            // (fall through with the existing user id)
            await upsertStaffProfile(client, exUser.rows[0].id, empCode, p);
            committed++;
            const ve2 = row.validation_errors as { warnings?: string[] } | null;
            pushReportRow(row, p, empCode, "LINKED_EXISTING_USER", true, ve2?.warnings ?? []);
            continue;
          }

          // New user: create identity + roles + departments + staff profile.
          const insUser = await client.query(
            `INSERT INTO public.users
               (unique_id, name, email, phone, role, status, auth_provider, login_identifier, password_hash)
             VALUES ($1::text, $2::text, $3::text, $4, $5, $6, 'email', $7, $8)
             ON CONFLICT (unique_id) DO NOTHING
             RETURNING id`,
            [
              empCode,
              String(p.full_name ?? "").trim(),
              String(p.email ?? "").trim(),
              p.phone ?? null,
              String(p.role ?? "staff").trim().toLowerCase(),
              String(p.status ?? "ACTIVE").trim().toUpperCase() || "ACTIVE",
              String(p.full_name ?? empCode).trim(),
              p.password_hash ?? null,
            ]
          );
          const userId = insUser.rows[0]?.id;
          if (!userId) {
            skippedDup++;
            const ve3 = row.validation_errors as { warnings?: string[] } | null;
            pushReportRow(row, p, empCode, "SKIPPED_DUPLICATE", false, ve3?.warnings ?? []);
            continue;
          }

          // Auto-generate onboarding password + one-time login PIN for new
          // users (shown once in the import report; user changes on 1st login).
          const { password: newPw, pin: newPin, passwordHash: pwHash, pinHash } =
            await buildOnboardingCredentials(String(p.role ?? "staff"));
          await client.query(
            `UPDATE public.users
               SET password_hash = $1, pin_hash = $2, photo_url = $3, qr_code = $4
             WHERE id = $5::uuid`,
            [pwHash, pinHash, String(p.photo_url ?? "").trim() || null, String(p.qr_code ?? "").trim() || null, userId]
          );
          // Record generated passwords so the import report can show them (one-time).
          generatedPasswords.push({ empCode, password: newPw, pin: newPin });

          // Secondary roles (user_roles) — for any role beyond the primary.
          if (p.roles && Array.isArray(p.roles)) {
            for (const secondary of p.roles) {
              await client.query(
                `INSERT INTO public.user_roles (user_id, role)
                 VALUES ($1::uuid, $2)
                 ON CONFLICT DO NOTHING`,
                [userId, String(secondary).trim().toLowerCase()]
              );
            }
          }

          // Department membership — use the department code (text) from CSV.
          // The departments table uses code as its primary key.
          if (String(p.department ?? "").trim()) {
            const deptCode = String(p.department).trim();
            const deptCheck = await client.query(
              `SELECT 1 FROM public.departments WHERE code = $1 LIMIT 1`,
              [deptCode]
            );
            if (deptCheck.rows.length > 0) {
              await client.query(
                `INSERT INTO public.user_departments (user_id, department_id, is_primary)
                 VALUES ($1::uuid, $2, TRUE)
                 ON CONFLICT (user_id, department_id) DO NOTHING`,
                [userId, deptCode]
              );
            } else {
              warnings.push(`department "${deptCode}" not found in departments table — skipping membership`);
            }
          }

          await upsertStaffProfile(client, userId, empCode, p);
          newStaffIds.push(userId);
          committed++;
          const ve4 = row.validation_errors as { warnings?: string[] } | null;
          pushReportRow(row, p, empCode, "COMMITTED", true, [...(ve4?.warnings ?? []), ...warnings]);
        }

        await client.query(
          `UPDATE public.import_batches
            SET status = 'COMMITTED', committed_at = now()
            WHERE id = $1::uuid`,
          [batch.id]
        );

        return { committed, skippedDup, newStaffIds, generatedPasswords, reportRows };
      },
      [
        {
          idempotencyKey: `cej.staff.commit.${batchCode}`,
          source: "cej_imports",
          eventType: "CEJ_STAFF_IMPORT_COMMITTED",
          entityRef: batchCode,
          payload: { batchCode, kind: "staff" },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    const { committed, skippedDup, generatedPasswords, reportRows } = commitRes.data as {
      committed: number;
      skippedDup: number;
      generatedPasswords: Array<{ empCode: string; password: string; pin: string }>;
      reportRows: Array<{
        rowNo: number;
        code: string;
        name: string;
        email: string;
        role: string;
        staffCategory: string;
        department: string;
        employmentType: string;
        status: "COMMITTED" | "SKIPPED_DUPLICATE" | "LINKED_EXISTING_USER";
        errors: string[];
        warnings: string[];
        committed: boolean;
      }>;
    };

    return NextResponse.json({
      success: true,
      data: {
        batchCode,
        committed,
        skippedDuplicates: skippedDup,
        quarantined: batch.error_rows,
        // One-time display of auto-generated credentials for the admin to
        // hand to the employee. Hashes are in the DB; plaintext shown here
        // is NOT re-served by any later endpoint.
        generatedCredentials: generatedPasswords,
        report: reportRows,
        note:
          committed > 0
            ? `${committed} staff committed, ${skippedDup} duplicates skipped, ${batch.error_rows} quarantined (not committed)`
            : "Nothing to commit (all rows were duplicates or quarantined)",
      },
    });
  } catch (e) {
    console.error("[imports/staff/commit]", e);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Commit failed" } },
      { status: 500 }
    );
  }
}

/**
 * Create-or-update the staff_profiles row for a user.
 * employee_code is the natural key; the CHECK constraints on
 * staff_category / employment_type / outsourced-vendor are enforced by the DB.
 */
async function upsertStaffProfile(
  client: any,
  userId: string,
  empCode: string,
  p: Record<string, any>
) {
  const staffCategoryId = String(p.staff_category ?? "ADMINISTRATIVE").trim().toUpperCase();
  const employment = String(p.employment_type ?? "PERMANENT").trim().toUpperCase() || "PERMANENT";
  const vendorRef = String(p.vendor_contract_ref ?? "").trim() || null;
  const vendorExpiry = String(p.vendor_contract_expires_at ?? "").trim() || null;
  // OUTSOURCED without a vendor contract is a CHECK violation → the DB will
  // reject it; surface that as a clean error rather than a crash.
  if (employment === "OUTSOURCED" && (!vendorRef || !vendorExpiry)) {
    throw new Error(
      `OUTSOURCED staff "${empCode}" requires vendor_contract_ref + vendor_contract_expires_at`
    );
  }

  const ins = await client.query(
    `INSERT INTO public.staff_profiles
       (staff_id, employee_code, full_name, staff_category, designation,
        system_role_key, employment_type, primary_department,
        desk_unit, block_or_zone, reporting_to_role, reporting_to_staff_id,
        escalation_sla_hours, shift_or_working_hours, allowed_campus_zones,
        map_visibility_mode, vendor_contract_ref, vendor_contract_expires_at, verified_email,
        verified_phone, emergency_contact, notification_channel, owner_role)
     VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
             $13, $14, $15::text[], $16, $17, $18::timestamptz, $19, $20, $21, $22, $23)
     ON CONFLICT (employee_code) DO UPDATE SET
       full_name = EXCLUDED.full_name,
       staff_category = EXCLUDED.staff_category,
       designation = COALESCE(EXCLUDED.designation, staff_profiles.designation),
       system_role_key = EXCLUDED.system_role_key,
       employment_type = EXCLUDED.employment_type,
       primary_department = COALESCE(EXCLUDED.primary_department, staff_profiles.primary_department)
     RETURNING staff_id`,
    [
      userId,
      empCode,
      String(p.full_name ?? "").trim(),
      staffCategoryId,
      String(p.designation ?? "").trim() || null,
      String(p.role ?? "staff").trim().toLowerCase(),
      employment,
      String(p.department ?? "").trim() || null,
      String(p.desk_unit ?? "").trim() || null,
      String(p.block_or_zone ?? "").trim() || null,
      String(p.reporting_to_role ?? "").trim() || null,
      String(p.reporting_to_staff_id ?? "").trim() || null,
      p.escalation_sla_hours ? Number(p.escalation_sla_hours) : null,
      String(p.shift_or_working_hours ?? "").trim() || null,
      csvToArray(String(p.allowed_campus_zones ?? "")),
      'block_occupancy', // default map_visibility_mode
      vendorRef,
      vendorExpiry,
      String(p.verified_email ?? p.email ?? "").trim() || null,
      String(p.phone ?? "").trim() || null,
      String(p.emergency_contact ?? "").trim() || null,
      String(p.notification_channel ?? "").trim() || null,
      String(p.owner_role ?? "admin").trim().toLowerCase(),
    ]
  );

  // Also mirror the minimal record into employee_details for teaching/office
  // staff so the older faculty/office views keep working.
  const catLower = staffCategoryId.toLowerCase();
  if (catLower === "teaching" || catLower === "administrative") {
    await client.query(
      `INSERT INTO public.employee_details
         (user_id, employee_id, designation, joining_date, is_hod, department_id, staff_category)
       VALUES ($1::uuid, $2, $3, $4::date, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE SET
         designation = COALESCE(EXCLUDED.designation, employee_details.designation),
         department_id = COALESCE(EXCLUDED.department_id, employee_details.department_id)`,
      [
        userId,
        empCode,
        String(p.designation ?? "").trim() || null,
        String(p.joining_date ?? "").trim() || null,
        String(p.is_hod ?? "").toLowerCase() === "true",
        String(p.department ?? "").trim() || null,
        catLower === "teaching" ? "teaching_faculty" : "office_staff",
      ]
    );
  }
  return ins;
}

function csvToArray(v: string): string[] {
  const s = v.trim();
  if (!s) return [];
  return s.split(/[;|]/).map((x) => x.trim()).filter(Boolean);
}

export const POST = withMutationGuard(handleCommit, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});
