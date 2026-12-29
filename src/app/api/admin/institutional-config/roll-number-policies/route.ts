// GET  /api/admin/institutional-config/roll-number-policies — list roll number policies
// POST /api/admin/institutional-config/roll-number-policies — create a policy
// PATCH /api/admin/institutional-config/roll-number-policies — update a policy
// DELETE /api/admin/institutional-config/roll-number-policies?id=... — deprecate a policy
//
// Admin/sysadmin only. Token-based formats only (no executable expressions).

import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query, withTransaction } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

interface PolicyRow {
  id: string;
  name: string;
  code: string;
  description: string | null;
  format_template: string;
  admission_year_token: string;
  institution_code: string | null;
  program_code: string | null;
  department_code: string | null;
  sequence_length: number;
  sequence_start: number;
  sequence_scope: string;
  separator: string | null;
  uniqueness_scope: string;
  effective_from: string | null;
  effective_until: string | null;
  allow_manual_override: boolean;
  status: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

const ALLOWED_TOKEN_NAMES = [
  "ADMISSION_YEAR",
  "INSTITUTION_CODE",
  "PROGRAM_CODE",
  "DEPARTMENT_CODE",
  "CLASS_CODE",
  "SEQUENCE",
] as const;

function validateFormat(template: string): string | null {
  // Reject if template contains dangerous expressions (e.g. JS execution).
  if (template.includes("${") || template.includes("(") || template.includes(")") || template.includes(";") || template.includes("|")) {
    return "Template must use {TOKEN_NAME} placeholders only; no expressions or functions.";
  }
  const used = template.match(/\{([A-Z_]+)\}/g);
  if (!used) return "Template must contain at least one {TOKEN} placeholder.";
  for (const m of used) {
    const name = m.slice(1, -1);
    if (!ALLOWED_TOKEN_NAMES.includes(name as any)) {
      return `Unknown token {${name}}. Allowed: ${ALLOWED_TOKEN_NAMES.join(", ")}.`;
    }
  }
  // Sequence must appear if sequence_length > 0.
  if (!template.includes("{SEQUENCE}") && template.toLowerCase().includes("sequence")) {
    return "Template references sequence but is missing {SEQUENCE} token.";
  }
  return null;
}

async function listPolicies(_req: NextRequest, _ctx: ApiChainContext) {
  try {
    const { rows } = await query<PolicyRow>(
      `SELECT id, name, code, description, format_template,
              admission_year_token, institution_code, program_code, department_code,
              sequence_length, sequence_start, sequence_scope, separator, uniqueness_scope,
              effective_from, effective_until, allow_manual_override, status,
              created_by, created_at, updated_at
         FROM roll_number_policies
        ORDER BY created_at DESC`
    );
    return ok(rows);
  } catch (err) {
    log.error({ msg: "roll_number_policies.list_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list policies", 500);
  }
}

async function createPolicy(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);

    const name = String(body.name ?? "").trim();
    const code = String(body.code ?? "").trim().toUpperCase();
    const formatTemplate = String(body.formatTemplate ?? "").trim();
    const sequenceLength = Number(body.sequenceLength ?? 4);
    const sequenceStart = Number(body.sequenceStart ?? 1);
    const sequenceScope = String(body.sequenceScope ?? "department");
    const uniquenessScope = String(body.uniquenessScope ?? "institution");
    const allowManualOverride = body.allowManualOverride === true;
    const status = String(body.status ?? "active");

    if (!name || name.length < 3) return fail("VALIDATION_ERROR", "Name is required (min 3 chars)", 400);
    if (!code || !/^[A-Z0-9_]+$/.test(code)) return fail("VALIDATION_ERROR", "Code must be A-Z/0-9/_", 400);
    if (!formatTemplate) return fail("VALIDATION_ERROR", "Format template is required", 400);
    if (!Number.isInteger(sequenceLength) || sequenceLength < 1 || sequenceLength > 12) {
      return fail("VALIDATION_ERROR", "sequenceLength must be 1-12", 400);
    }
    if (!Number.isInteger(sequenceStart) || sequenceStart < 0) {
      return fail("VALIDATION_ERROR", "sequenceStart must be >= 0", 400);
    }
    const formatErr = validateFormat(formatTemplate);
    if (formatErr) return fail("INVALID_FORMAT", formatErr, 400);
    if (!["department", "program", "admission_batch", "class", "institution"].includes(sequenceScope)) {
      return fail("VALIDATION_ERROR", "sequenceScope must be one of: department, program, admission_batch, class, institution", 400);
    }
    if (!["institution", "department", "program", "class"].includes(uniquenessScope)) {
      return fail("VALIDATION_ERROR", "uniquenessScope must be one of: institution, department, program, class", 400);
    }
    if (!["active", "inactive", "deprecated"].includes(status)) {
      return fail("VALIDATION_ERROR", "status must be active/inactive/deprecated", 400);
    }

    const { rows } = await withTransaction(async (client) => {
      const { rows: r } = await client.query<PolicyRow>(
        `INSERT INTO roll_number_policies (
           name, code, description, format_template, admission_year_token,
           institution_code, program_code, department_code,
           sequence_length, sequence_start, sequence_scope, separator, uniqueness_scope,
           effective_from, effective_until, allow_manual_override, status, created_by
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
         )
         RETURNING id, name, code, description, format_template,
           admission_year_token, institution_code, program_code, department_code,
           sequence_length, sequence_start, sequence_scope, separator, uniqueness_scope,
           effective_from, effective_until, allow_manual_override, status,
           created_by, created_at, updated_at`,
        [
          name, code, body.description ? String(body.description) : null, formatTemplate,
          String(body.admissionYearToken ?? "ADMISSION_YEAR"),
          body.institutionCode ? String(body.institutionCode) : null,
          body.programCode ? String(body.programCode) : null,
          body.departmentCode ? String(body.departmentCode) : null,
          sequenceLength, sequenceStart, sequenceScope,
          body.separator ? String(body.separator) : null,
          uniquenessScope,
          body.effectiveFrom ? new Date(String(body.effectiveFrom)) : null,
          body.effectiveUntil ? new Date(String(body.effectiveUntil)) : null,
          allowManualOverride, status, auth.userId,
        ]
      );
      return { rows: r };
    });
    return ok({ policy: rows[0] }, 201);
  } catch (err) {
    log.error({ msg: "roll_number_policies.create_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to create policy", 500);
  }
}

async function updatePolicy(req: NextRequest, ctx: ApiChainContext) {
  const { auth } = ctx;
  try {
    const id = req.headers.get("x-id") ?? (await req.json().catch(() => null))?.id;
    if (!id) return fail("MISSING_ID", "Policy id required", 400);
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return fail("BAD_BODY", "Invalid JSON body", 400);

    const formatTemplate = body.formatTemplate ? String(body.formatTemplate) : null;
    if (formatTemplate) {
      const formatErr = validateFormat(formatTemplate);
      if (formatErr) return fail("INVALID_FORMAT", formatErr, 400);
    }

    const sets: string[] = ["updated_at = now()"];
    const params: any[] = [];
    const push = (col: string, val: any) => { params.push(val); sets.push(`${col} = $${params.length}`); };

    if (body.name !== undefined) push("name", String(body.name).trim());
    if (body.code !== undefined) push("code", String(body.code).trim().toUpperCase());
    if (body.description !== undefined) push("description", body.description ? String(body.description) : null);
    if (body.formatTemplate !== undefined) push("format_template", formatTemplate);
    if (body.admissionYearToken !== undefined) push("admission_year_token", String(body.admissionYearToken));
    if (body.institutionCode !== undefined) push("institution_code", body.institutionCode ? String(body.institutionCode) : null);
    if (body.programCode !== undefined) push("program_code", body.programCode ? String(body.programCode) : null);
    if (body.departmentCode !== undefined) push("department_code", body.departmentCode ? String(body.departmentCode) : null);
    if (body.sequenceLength !== undefined) push("sequence_length", Number(body.sequenceLength));
    if (body.sequenceStart !== undefined) push("sequence_start", Number(body.sequenceStart));
    if (body.sequenceScope !== undefined) push("sequence_scope", String(body.sequenceScope));
    if (body.separator !== undefined) push("separator", body.separator ? String(body.separator) : null);
    if (body.uniquenessScope !== undefined) push("uniqueness_scope", String(body.uniquenessScope));
    if (body.effectiveFrom !== undefined) push("effective_from", body.effectiveFrom ? new Date(String(body.effectiveFrom)) : null);
    if (body.effectiveUntil !== undefined) push("effective_until", body.effectiveUntil ? new Date(String(body.effectiveUntil)) : null);
    if (body.allowManualOverride !== undefined) push("allow_manual_override", body.allowManualOverride === true);
    if (body.status !== undefined) push("status", String(body.status));

    const { rows } = await query<PolicyRow>(
      `UPDATE roll_number_policies SET ${sets.join(", ")}
       WHERE id = $${params.length + 1}
       RETURNING id, name, code, description, format_template,
         admission_year_token, institution_code, program_code, department_code,
         sequence_length, sequence_start, sequence_scope, separator, uniqueness_scope,
         effective_from, effective_until, allow_manual_override, status,
         created_by, created_at, updated_at`,
      [...params, id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Policy not found", 404);
    return ok({ policy: rows[0] });
  } catch (err) {
    log.error({ msg: "roll_number_policies.update_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to update policy", 500);
  }
}

async function deletePolicy(req: NextRequest, ctx: ApiChainContext) {
  try {
    const id = (await req.json().catch(() => null))?.id ?? req.headers.get("x-id");
    if (!id) return fail("MISSING_ID", "Policy id required", 400);
    const { rows } = await query(
      `UPDATE roll_number_policies SET status = 'deprecated', updated_at = now() WHERE id = $1 RETURNING id`,
      [id]
    );
    if (rows.length === 0) return fail("NOT_FOUND", "Policy not found", 404);
    return ok({ id: rows[0].id, status: "deprecated" });
  } catch (err) {
    log.error({ msg: "roll_number_policies.delete_failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to deprecate policy", 500);
  }
}

export const GET = withApiChain(listPolicies, {
  route: "/api/admin/institutional-config/roll-number-policies",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "rnp_list", maxRequests: 60 },
});

export const POST = withApiChain(createPolicy, {
  route: "/api/admin/institutional-config/roll-number-policies",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "rnp_create", maxRequests: 20 },
});

export const PATCH = withApiChain(updatePolicy, {
  route: "/api/admin/institutional-config/roll-number-policies",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "rnp_update", maxRequests: 30 },
});

export const DELETE = withApiChain(deletePolicy, {
  route: "/api/admin/institutional-config/roll-number-policies",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "rnp_delete", maxRequests: 10 },
});
