// src/lib/import-error-codes.ts
//
// Stable, machine-readable validation error codes for the staff/student
// import pipelines.
//
// DESIGN RULES (per the #3 task):
//   - A code identifies the CONDITION, never the wording. `message` carries
//     the human-readable reason; the code is what a frontend branches on.
//     Codes are independent of message text — rewording a message never
//     changes its code.
//   - Codes are a FINITE, documented set. Do not add ad-hoc codes.
//   - Codes are deterministic: the same validation condition always yields
//     the same code.
//   - Codes are NEVER derived from arbitrary message text, and never carry
//     database errors, stack traces, SQL, or sensitive values.
//   - Codes distinguish validation errors (ERROR_*) from operational
//     warnings (WARNING_*). They are not used for operational failures
//     (those keep their existing HTTP-level codes: BAD_REQUEST, etc.).
//
// This module is the single source of truth. Producers import the constant;
// they never inline a code string.

/**
 * Stable error/warning codes emitted by the staff + student import validators.
 *
 * Naming: ERROR_* = blocks commit (row quarantined). WARNING_* = advisory
 * (row may still commit). The prefix is the severity contract.
 */
export const IMPORT_ERROR_CODES = {
  // ── Required / presence ────────────────────────────────────────────────
  /** A required field is missing or empty. */
  ERROR_REQUIRED_FIELD: "ERROR_REQUIRED_FIELD",
  /** A required field failed its format check (e.g. email, roll number). */
  ERROR_INVALID_FORMAT: "ERROR_INVALID_FORMAT",

  // ── Enum / registry membership ─────────────────────────────────────────
  /** A value is not in its allowed set (role registry, category, status…). */
  ERROR_VALUE_NOT_ALLOWED: "ERROR_VALUE_NOT_ALLOWED",

  // ── Uniqueness / duplication ───────────────────────────────────────────
  /** The record's key already exists in the file or database (duplicate). */
  ERROR_DUPLICATE: "ERROR_DUPLICATE",
  /** An existing record conflicts with the proposed values (staff emp_code). */
  ERROR_CONFLICT: "ERROR_CONFLICT",

  // ── Referential integrity ──────────────────────────────────────────────
  /** A referenced entity could not be resolved (department, section, manager). */
  ERROR_REFERENCE_NOT_FOUND: "ERROR_REFERENCE_NOT_FOUND",

  // ── Conditional / domain rules ─────────────────────────────────────────
  /** A domain rule requiring a field when another condition holds (OUTSOURCED). */
  ERROR_CONDITIONAL_FIELD_REQUIRED: "ERROR_CONDITIONAL_FIELD_REQUIRED",

  // ── Warnings (advisory; row may still commit) ──────────────────────────
  /** An optional field is missing — will default. */
  WARNING_OPTIONAL_FIELD_MISSING: "WARNING_OPTIONAL_FIELD_MISSING",
  /** A value is outside its expected set but will be defaulted/coerced. */
  WARNING_VALUE_DEFAULTED: "WARNING_VALUE_DEFAULTED",
  /** A format did not match a known rule but is not fatal. */
  WARNING_FORMAT_UNMATCHED: "WARNING_FORMAT_UNMATCHED",
  /** A generated value was assigned (e.g. auto emp_code). */
  WARNING_VALUE_GENERATED: "WARNING_VALUE_GENERATED",
  /** An existing record was detected and will be skipped (idempotent re-import). */
  WARNING_SKIPPED_EXISTING: "WARNING_SKIPPED_EXISTING",
  /** A referenced optional entity/role is not in the registry — dropped. */
  WARNING_REFERENCE_DROPPED: "WARNING_REFERENCE_DROPPED",
  /** A dated value is in the past / expired — quarantine advisory. */
  WARNING_EXPIRED: "WARNING_EXPIRED",
} as const;

export type ImportErrorCode = (typeof IMPORT_ERROR_CODES)[keyof typeof IMPORT_ERROR_CODES];

/**
 * A coded validation issue. Producers emit these; consumers may read either
 * `message` (human text, unchanged) or `code` (stable machine key).
 *
 * NOTE: this is additive to the existing structures. Student bulk errors are
 * already objects ({row, field, message}) — `code` slots in without breaking
 * the `.message`/`.row` consumers. Staff/admin-student row errors remain
 * strings in the response for backward compatibility; the codes are carried
 * in the parallel `error_codes[]` array (same index) so no consumer breaks.
 */
export interface CodedImportIssue {
  code: ImportErrorCode;
  message: string;
  field?: string;
}
