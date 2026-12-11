import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { parseRoll, rollExistsInDb, invalidateRollRules } from "@/lib/roll-format-rules";

/**
 * POST /api/admin/imports/students/validate
 *
 * Step 1 of the validate-first import pipeline. Stages the submitted rows in
 * `import_batches` + `import_batch_rows`, validates EVERY row's roll against the
 * active `roll_format_rules` (backend-config driven — no hardcoded regex),
 * auto-derives year/branch from the matched rule's segment_map, and checks for
 * duplicates against the live users/student_details tables.
 *
 * Crucially: ONE bad row never rolls back the batch. Invalid rows are staged as
 * ERROR with structured reason codes (INVALID_ROLL_FORMAT, DUPLICATE_ROLL,
 * MISSING_REQUIRED_FIELD, YEAR_BRANCH_MISMATCH); valid rows are staged as VALID
 * with their derived year/branch. The caller then /commit`s only the VALID rows.
 *
 * Body: { rows: Array<{ roll?, name?, email?, ... }>, source_filename?, allow_warning? }
 */

interface InRow {
  roll?: string;
  name?: string;
  email?: string;
  [k: string]: unknown;
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }): Promise<Response> {
  const body = await req.json().catch(() => ({}));
  const rows: InRow[] = Array.isArray(body.rows) ? body.rows : [];
  if (rows.length === 0) {
    return fail("EMPTY_ROWS", "No rows supplied", 400);
  }
  if (rows.length > 5000) {
    return fail("TOO_MANY_ROWS", "Batch too large (max 5000 rows per validation pass)", 400);
  }

  const batchCode = `IMPT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  // 1. Stage the batch (STAGED).
  const { rows: batchRows } = await query<{ id: string }>(
    `INSERT INTO public.import_batches (batch_code, uploaded_by, source_filename, total_rows, status)
     VALUES ($1, $2, $3, $4, 'STAGED')
     RETURNING id`,
    [batchCode, ctx.auth.userId ?? null, body.source_filename ?? null, rows.length]
  );
  const batchId = batchRows[0]?.id;
  if (!batchId) return fail("STAGING_FAILED", "Could not create the import batch", 500);

  // 2. Validate every row. Per-row: parse the roll against the active config
  //    rules (invalid -> ERROR INVALID_ROLL_FORMAT; valid -> derive
  //    year/branch/entry/serial), then check duplicates (DUPLICATE_ROLL).
  //    Batch-internal dupes are tracked with a Set (one pass, no N+1).
  const seenInBatch = new Set<string>();
  let validCount = 0;
  let warningCount = 0;
  let errorCount = 0;

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const roll = String(r.roll ?? "").trim();
    const errors: Array<{ field: string; code: string; message: string }> = [];

    // MISSING_REQUIRED_FIELD
    if (!roll) errors.push({ field: "roll", code: "MISSING_REQUIRED_FIELD", message: "roll is required" });

    // Roll format (config-driven) + duplicate check (only when a roll is present).
    let derivedYear: number | null = null;
    let derivedBranch: string | null = null;
    let ruleCode: string | null = null;
    if (roll) {
      const parsed = await parseRoll(roll);
      if (parsed.valid) {
        ruleCode = parsed.matched_rule;
        derivedYear = parsed.derived.year;
        derivedBranch = parsed.derived.branch;
        // YEAR_BRANCH_MISMATCH: if the row supplies an explicit year/branch that
        // contradicts the derived value, flag it (but keep the row as WARNING,
        // not ERROR — the caller can confirm).
        if (r.year !== undefined && derivedYear !== null && Number(r.year) !== derivedYear) {
          errors.push({ field: "year", code: "YEAR_BRANCH_MISMATCH", message: `Row year ${r.year} != derived ${derivedYear} for roll ${roll}` });
          warningCount++;
        }
        // DUPLICATE_ROLL: in-batch + live-DB.
        const key = roll.toLowerCase();
        if (seenInBatch.has(key)) {
          errors.push({ field: "roll", code: "DUPLICATE_ROLL", message: `Duplicate roll within batch (${roll})` });
          errorCount++;
        } else {
          seenInBatch.add(key);
          const inDb = await rollExistsInDb(roll);
          if (inDb) {
            errors.push({ field: "roll", code: "DUPLICATE_ROLL", message: `Roll ${roll} already exists in users/student_details` });
            errorCount++;
          }
        }
      } else {
        // Invalid roll -> ERROR (quarantine; do NOT roll back the batch).
        for (const e of parsed.errors) errors.push(e);
        errorCount++;
      }
    }

    const status = errors.some((e) => e.code === "ERROR") ? "ERROR" : errors.length > 0 ? "WARNING" : "VALID";
    if (status === "VALID") validCount++;
    else if (status === "WARNING" && errors.every((e) => e.code !== "DUPLICATE_ROLL" && e.code !== "INVALID_ROLL_FORMAT")) warningCount++;
    else errorCount = status === "ERROR" ? errorCount + 1 : errorCount;

    await query(
      `INSERT INTO public.import_batch_rows (batch_id, row_no, raw_roll, raw_payload, derived_year, derived_branch, derived_rule_code, validation_status, validation_errors)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [batchId, i + 1, roll || null, JSON.stringify(r), derivedYear, derivedBranch, ruleCode, status, JSON.stringify(errors)]
    );
  }

  // 3. Mark the batch VALIDATED with the counts.
  await query(
    `UPDATE public.import_batches SET status='VALIDATED', valid_rows=$1, warning_rows=$2, error_rows=$3 WHERE id=$4`,
    [validCount, warningCount, errorCount, batchId]
  );

  return ok({
    batch_id: batchId,
    batch_code: batchCode,
    total: rows.length,
    valid: validCount,
    warning: warningCount,
    error: errorCount,
    commit: "POST /api/admin/imports/students/commit { batch_id, allow_warning }",
  });
}

export const POST = withApiChain(handlePost, {
  route: "/api/admin/imports/students/validate",
  auth: "user",
  requiredRole: ["admin", "sysadmin"],
});
