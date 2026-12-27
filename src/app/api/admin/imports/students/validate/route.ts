import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { IMPORT_ERROR_CODES } from "@/lib/import-error-codes";

/**
 * POST /api/admin/imports/students/validate
 *
 * Dry-run CSV/JSON ingestion. Parses rows, validates against roll_format_rules
 * and known sections, stages results into import_batches + import_batch_rows
 * (VALID | WARNING | ERROR). No domain writes — quarantine only.
 *
 * Body: { csv?: string, json?: unknown[], format?: "csv"|"json" }
 */
async function handleValidate(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));

    let rows: any[];
    if (body.json && Array.isArray(body.json)) {
      rows = body.json;
    } else if (typeof body.csv === "string" && body.csv.trim()) {
      rows = parseCsv(body.csv);
    } else {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "Provide csv (string) or json (array)" } },
        { status: 400 }
      );
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { success: true, data: { total: 0, valid: 0, warning: 0, error: 0, batchId: null } }
      );
    }

    // Load roll format rules (zero hardcoded)
    const rollRules = await query(
      `SELECT rule_code, description, pattern_regex, segment_map
       FROM public.roll_format_rules WHERE pattern_regex IS NOT NULL
       LIMIT 50`
    );

    // Load active sections for section resolution
    const sectionsRes = await query(
      `SELECT section_id, regulation_code, branch_code, section_name,
              academic_year, year_of_study, semester_no, max_strength
       FROM public.class_sections WHERE is_active = TRUE`
    );
    const sections = sectionsRes.rows;

    const results = rows.map((row, idx) => {
      const roll = String(row.ht_no ?? row.roll ?? row.roll_no ?? "").trim();
      const name = String(row.name ?? "").trim();
      const dept = String(row.department ?? row.branch ?? "").trim().toUpperCase();
      const sectionName = String(row.section ?? "").trim().toUpperCase();
      const admissionYear = row.admission_year != null ? Number(row.admission_year) : null;

      const errors: string[] = [];
      const warnings: string[] = [];
      // Parallel stable machine-readable codes (same index as errors[]/warnings[]).
      // Additive: string arrays preserved for legacy consumers.
      const errorCodes: string[] = [];
      const warningCodes: string[] = [];

      if (!roll) { errors.push("ht_no is required"); errorCodes.push(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD); }
      if (!name) { errors.push("name is required"); errorCodes.push(IMPORT_ERROR_CODES.ERROR_REQUIRED_FIELD); }

      // Match roll against regex rules
      let matched = false;
      for (const rule of rollRules.rows) {
        try {
          const re = new RegExp(rule.pattern_regex);
          if (re.test(roll)) {
            matched = true;
            const segMap = rule.segment_map || {};
            const captures = roll.match(re) || [];
            // Map segments via segment_map keys
            break;
          }
        } catch {
          /* malformed regex — skip */
        }
      }
      if (roll && !matched) {
        warnings.push(`Roll format "${roll}" did not match any roll_format_rules pattern`);
        warningCodes.push(IMPORT_ERROR_CODES.WARNING_FORMAT_UNMATCHED);
      }

      // Resolve section
      if (dept || sectionName) {
        const found = sections.find(
          (s: any) =>
            (dept && s.branch_code?.toUpperCase() === dept) &&
            (!sectionName || s.section_name?.toUpperCase() === sectionName)
        );
        if (dept && !found) {
          errors.push(`Department "${dept}" has no active section for this academic year`);
          errorCodes.push(IMPORT_ERROR_CODES.ERROR_REFERENCE_NOT_FOUND);
        }
      }

      const status: "VALID" | "WARNING" | "ERROR" =
        errors.length > 0 ? "ERROR" : warnings.length > 0 ? "WARNING" : "VALID";

      return {
        rowNo: idx + 1,
        roll,
        name,
        department: dept || null,
        section: sectionName || null,
        admissionYear,
        status,
        errors,
        warnings,
        errorCodes,
        warningCodes,
      };
    });

    // Stage into import_batches + import_batch_rows (quarantine, no domain writes)
    const batchCode = `STU-${Date.now()}`;
    const total = results.length;
    const validCount = results.filter((r) => r.status === "VALID").length;
    const warnCount = results.filter((r) => r.status === "WARNING").length;
    const errCount = results.filter((r) => r.status === "ERROR").length;

    await withOutboxTransaction(
      async (client) => {
        const ins = await client.query(
          `INSERT INTO public.import_batches
             (batch_code, uploaded_by, source_filename, total_rows,
              valid_rows, warning_rows, error_rows, status, error_detail)
           VALUES ($1, $2::uuid, $3, $4, $5, $6, $7, 'STAGED', $8)
           RETURNING id`,
          [
            batchCode,
            actor.userId,
            "students-validate",
            total,
            validCount,
            warnCount,
            errCount,
            { staged: true, dryRun: true }
          ]
        );
        const batchId = ins.rows[0].id;

        for (const r of results) {
          await client.query(
            `INSERT INTO public.import_batch_rows
               (batch_id, row_no, raw_roll, raw_payload,
                validation_status, validation_errors)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              batchId,
              r.rowNo,
              r.roll,
              {
                name: r.name,
                department: r.department,
                section: r.section,
                admissionYear: r.admissionYear,
                warnings: r.warnings
              },
              r.status,
              r.errors
            ]
          );
        }

        return { batchId };
      },
      [
        {
          idempotencyKey: `cej.stu.validate.${batchCode}`,
          source: "cej_imports",
          eventType: "CEJ_STUDENT_IMPORT_STAGED",
          entityRef: batchCode,
          payload: { batchCode, total, valid: validCount, warning: warnCount, error: errCount },
          actorId: actor.userId,
          actorRole: actor.role,
        }
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({
      success: true,
      data: {
        batchId: batchCode,
        total,
        valid: validCount,
        warning: warnCount,
        error: errCount,
        // Map camelCase result fields to the snake_case wire contract used by
        // the staff route (error_codes/warning_codes parallel errors[]/warnings[]).
        rows: results.map((r) => ({
          ...r,
          error_codes: r.errorCodes,
          warning_codes: r.warningCodes,
        })),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

/** Minimal CSV parser: header row + data rows, no external deps. */
function parseCsv(csv: string): any[] {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = vals[i] ?? ""; });
    return row;
  });
}

export const POST = withMutationGuard(handleValidate, {
  requiredRole: ["sysadmin", "admin"],
});
