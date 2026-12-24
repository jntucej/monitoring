import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/cej/outbox";

/**
 * POST /api/admin/imports/staff/validate
 *
 * Dry-run bulk import for NON-STUDENT (employee) records. Reuses the exact
 * staged/quarantine pattern from imports/students:
 *   - parses CSV or JSON rows
 *   - validates each row (role in registry, staff_category/employment_type in
 *     their CHECK lists, required fields present, OUTSOURCED vendor contract)
 *   - stages VALID | WARNING | ERROR into import_batches + import_batch_rows
 *   - ERROR rows are quarantined (not committed), no domain writes happen here
 *
 * Body: { csv?: string, json?: unknown[], kind?: "staff", sourceFilename?: string }
 *   kind currently only supports "staff" (faculty/office/hostel/outsourced are
 *   all the same row shape — the staff_category column selects the bucket).
 *
 * Returns: { batchCode, total, valid, warning, error, rows[] } — the caller
 * reviews the quarantined rows, then calls /commit with the batchCode.
 */

// ── Field maps (loaded from DB at request time where possible; these are
//    the CHECK-constraint value sets mirrored for fast client-side-ish
//    validation — the DB CHECK is the real gate, these are early fails) ──
const STAFF_CATEGORY_ALLOWED = [
  "TEACHING",
  "ADMINISTRATIVE",
  "TECHNICAL",
  "HOSTEL_ESTATE_SECURITY",
  "LIBRARY",
  "OUTSOURCED",
];
const EMPLOYMENT_TYPE_ALLOWED = [
  "PERMANENT",
  "ADHOC",
  "PART_TIME",
  "VISITING",
  "OUTSOURCED",
];
const USER_STATUS_ALLOWED = [
  "ACTIVE",
  "LOCKED",
  "SUSPENDED",
  "DISABLED",
  "DEPROVISIONED",
];

// Required fields — missing any of these → ERROR (quarantine).
// emp_code is OPTIONAL here: when blank, the commit stage auto-generates
// one (ROLE-seq, e.g. TF-0007). This is the "auto-generated EMP ID" path.
const REQUIRED = [
  "full_name",
  "email",
  "role",
  "staff_category",
];
// Conditional-required — only when employment_type === OUTSOURCED.
const OUTSOURCED_REQUIRED = ["vendor_contract_ref", "vendor_contract_expires_at"];
// Nice-to-have — missing → WARNING (still commits), not ERROR.
const OPTIONAL_WARN = [
  "designation",
  "department",
  "employment_type",
  "status",
];

async function handleValidate(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));
    const kind: string = (body.kind ?? "staff").toLowerCase();
    if (kind !== "staff") {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "UNSUPPORTED_KIND",
            message: `kind must be "staff" (got "${kind}")`,
          },
        },
        { status: 400 }
      );
    }

    let rows: any[];
    if (body.json && Array.isArray(body.json)) {
      rows = body.json;
    } else if (typeof body.csv === "string" && body.csv.trim()) {
      rows = parseCsv(body.csv);
    } else {
      return NextResponse.json(
        {
          success: false,
          error: { code: "BAD_REQUEST", message: "Provide csv (string) or json (array)" },
        },
        { status: 400 }
      );
    }

    if (rows.length === 0) {
      return NextResponse.json({
        success: true,
        data: { batchCode: null, total: 0, valid: 0, warning: 0, error: 0, rows: [] },
      });
    }

    // Load the real role registry from the DB (zero hardcoded role list).
    const roleRes = await query<{ code: string }>(
      `SELECT code FROM public.config_roles_registry WHERE is_active = TRUE`
    );
    const validRoles = new Set(roleRes.rows.map((r) => r.code));

    // Load existing unique_ids so a re-import of the same code is detected.
    const existing = await query<{ unique_id: string; name: string; email: string }>(
      `SELECT unique_id, name, email FROM public.users WHERE unique_id IS NOT NULL`
    );
    const existingById = new Map(existing.rows.map((r) => [r.unique_id, r]));

    // Auto-generation counters: find the highest seq per role prefix so newly
    // generated codes never collide with existing ones (gap-safe).
    const maxSeqs = new Map<string, number>();
    for (const role of validRoles) {
      const prefix = role.slice(0, 3).toUpperCase();
      const res = await query<{ unique_id: string | null }>(
        `SELECT unique_id FROM public.users
         WHERE unique_id ~ ('^' || $1 || '-[0-9]+$')
         ORDER BY CAST(SPLIT_PART(unique_id, '-', 2) AS INT) DESC
         LIMIT 1`,
        [prefix]
      );
      const mx = res.rows[0]?.unique_id ?? null;
      maxSeqs.set(role, mx ? parseInt(mx.split("-").pop()!, 10) : 0);
    }
    const seqCursor = new Map<string, number>(maxSeqs);

    function autoGenerateEmpCode(role: string): string {
      const key = role.slice(0, 3).toUpperCase();
      const cur = seqCursor.get(role) ?? 0;
      const next = cur + 1;
      seqCursor.set(role, next);
      return `${key}-${String(next).padStart(4, "0")}`;
    }

    const results = rows.map((row, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      // Normalise a row of any shape (csv keys are lower-cased by parseCsv).
      const r = (
        {
          emp_code: pick(row, "emp_code", "employee_code", "employee_id", "code"),
          full_name: pick(row, "full_name", "name"),
          email: pick(row, "email"),
          role: pick(row, "role", "system_role_key", "system_role"),
          staff_category: pick(row, "staff_category", "category"),
          designation: pick(row, "designation"),
          department: pick(row, "department", "department_id", "primary_department"),
          employment_type: pick(row, "employment_type", "employment"),
          status: pick(row, "status"),
          vendor_contract_ref: pick(row, "vendor_contract_ref", "vendor_ref"),
          vendor_contract_expires_at: pick(row, "vendor_contract_expires_at", "vendor_expires_at"),
          // optional
          phone: pick(row, "phone", "verified_phone"),
          desk_unit: pick(row, "desk_unit"),
          block_or_zone: pick(row, "block_or_zone", "block_zone"),
          reporting_to_role: pick(row, "reporting_to_role"),
          reporting_to_staff_id: pick(row, "reporting_to_staff_id", "reports_to"),
          escalation_sla_hours: pick(row, "escalation_sla_hours"),
          shift_or_working_hours: pick(row, "shift_or_working_hours", "shift"),
          allowed_campus_zones: pick(row, "allowed_campus_zones", "campus_zones"),
          verified_email: pick(row, "verified_email"),
          emergency_contact: pick(row, "emergency_contact"),
          notification_channel: pick(row, "notification_channel"),
          joining_date: pick(row, "joining_date", "joiningDate"),
          is_hod: pick(row, "is_hod", "isHod"),
          // photo / QR / PIN — set at commit time if present in the row
          photo_url: pick(row, "photo_url", "photo"),
          qr_code: pick(row, "qr_code", "qr"),
        }
      ) as Record<string, any>;

      // ── Required-field checks → ERROR ─────────────────────────────────
      for (const f of REQUIRED) {
        if (!String(r[f] ?? "").trim()) errors.push(`missing required field "${f}"`);
      }

      // ── role must be in the registry → ERROR ──────────────────────────
      const roleVal = String(r.role ?? "").trim().toLowerCase();
      if (roleVal && !validRoles.has(roleVal)) {
        errors.push(`role "${roleVal}" is not in the active role registry`);
      }

      // ── staff_category / employment_type in their CHECK lists → ERROR ─
      const cat = String(r.staff_category ?? "").trim().toUpperCase();
      if (r.staff_category && !STAFF_CATEGORY_ALLOWED.includes(cat)) {
        errors.push(
          `staff_category "${r.staff_category}" not in [${STAFF_CATEGORY_ALLOWED.join(", ")}]`
        );
      }
      const empType = String(r.employment_type ?? "").trim().toUpperCase();
      if (r.employment_type && !EMPLOYMENT_TYPE_ALLOWED.includes(empType)) {
        errors.push(
          `employment_type "${r.employment_type}" not in [${EMPLOYMENT_TYPE_ALLOWED.join(", ")}]`
        );
      }
      const status = String(r.status ?? "ACTIVE").trim().toUpperCase();
      if (r.status && !USER_STATUS_ALLOWED.includes(status)) {
        warnings.push(`status "${r.status}" not in [${USER_STATUS_ALLOWED.join(", ")}] — will default to ACTIVE`);
      }

      // ── OUTSOURCED requires vendor contract fields → ERROR ────────────
      if (empType === "OUTSOURCED") {
        for (const f of OUTSOURCED_REQUIRED) {
          if (!String(r[f] ?? "").trim()) errors.push(`OUTSOURCED staff require "${f}"`);
        }
      }

      // ── emp_code auto-generation (visible EMP ID, not internal UUID) ───
      // When the row has no emp_code, generate one as ROLE-prefixed seq
      // (e.g. TF-0007). This is the visible employee ID the user asked for.
      let code = String(r.emp_code ?? "").trim();
      if (!code) {
        const roleKey = String(r.role ?? "staff").trim().toLowerCase();
        code = autoGenerateEmpCode(roleKey);
        warnings.push(`emp_code missing — auto-generated "${code}"`);
        r.emp_code = code;
      }

      // ── duplicate emp_code / dual-time guard ─────────────────────────
      // The visible EMP ID (code) must be unique. If it already exists with
      // the SAME name+email → idempotent re-import, skip (no double entry).
      // If it exists with DIFFERENT data → hard conflict (ERROR), never a
      // silent second order of the same emp_code at dual time.
      if (code && existingById.has(code)) {
        const ex = existingById.get(code)!;
        const sameName =
          String(ex.name ?? "").trim().toLowerCase() ===
          String(r.full_name ?? "").trim().toLowerCase();
        const sameEmail =
          String(ex.email ?? "").trim().toLowerCase() ===
          String(r.email ?? "").trim().toLowerCase();
        if (sameName && sameEmail) {
          // idempotent re-import of an unchanged record → skip, not an error
          warnings.push(`emp_code ${code} already exists with same name/email — will be skipped`);
        } else {
          errors.push(
            `emp_code ${code} already exists with different name/email (conflict)`
          );
        }
      }

      // ── optional-field presence → WARNING (import still commits) ─────
      for (const f of OPTIONAL_WARN) {
        if (!String(r[f] ?? "").trim() && f !== "status" && f !== "employment_type") {
          warnings.push(`optional field "${f}" missing — will be null/default`);
        }
      }

      const validation_status = errors.length > 0 ? "ERROR" : warnings.length > 0 ? "WARNING" : "VALID";

      return {
        rowNo: idx + 1,
        code,
        name: String(r.full_name ?? ""),
        role: roleVal,
        status: validation_status,
        errors,
        warnings,
        payload: r,
      };
    });

    const total = results.length;
    const validCount = results.filter((x) => x.status === "VALID").length;
    const warnCount = results.filter((x) => x.status === "WARNING").length;
    const errCount = results.filter((x) => x.status === "ERROR").length;

    const batchCode = `STAFF-${Date.now()}`;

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
            body.sourceFilename ?? "staff-validate",
            total,
            validCount,
            warnCount,
            errCount,
            { staged: true, dryRun: true, kind: "staff" },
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
              r.code,
              r.payload,
              r.status,
              { errors: r.errors, warnings: r.warnings },
            ]
          );
        }
        return { batchId };
      },
      [
        {
          idempotencyKey: `cej.staff.validate.${batchCode}`,
          source: "cej_imports",
          eventType: "CEJ_STAFF_IMPORT_STAGED",
          entityRef: batchCode,
          payload: { batchCode, total, valid: validCount, warning: warnCount, error: errCount },
          actorId: actor.userId,
          actorRole: actor.role,
        },
      ],
      { currentUserId: actor.userId }
    );

    return NextResponse.json({
      success: true,
      data: {
        batchCode,
        total,
        valid: validCount,
        warning: warnCount,
        error: errCount,
        rows: results.map((x) => ({
          row: x.rowNo,
          emp_code: x.code,
          name: x.name,
          role: x.role,
          status: x.status,
          errors: x.errors,
          warnings: x.warnings,
        })),
      },
    });
  } catch (e) {
    console.error("[imports/staff/validate]", e);
    return NextResponse.json(
      { success: false, error: { code: "INTERNAL_ERROR", message: "Validation failed" } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handleValidate, {
  requiredRole: ["sysadmin", "admin", "hod", "principal"],
});

// ── helpers ─────────────────────────────────────────────────────────────────
function pick(row: Record<string, any>, ...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = row[k];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return undefined;
}

/** Minimal CSV parser: header row + quoted fields + CRLF. */
function parseCsv(csv: string): Record<string, string>[] {
  const lines = csv.replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  if (lines.length < 2) return [];
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitCsvLine(line);
    const obj: Record<string, string> = {};
    header.forEach((h, i) => (obj[h.trim().toLowerCase()] = vals[i] ?? ""));
    return obj;
  });
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}
