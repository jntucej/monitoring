/**
 * Shared view-model types for the reusable import wizard.
 *
 * These are PRESENTATION types only. They are derived by each lifecycle adapter
 * from its OWN backend response — the wizard never invents a common backend
 * contract and never resends rows to a commit endpoint. See adapters/.
 */

import type { CanonicalField } from "../mapping";

export type ImportSource = "academic-config" | "students" | "staff";

export type ImportStage =
  | "context"
  | "upload"
  | "map"
  | "validate"
  | "review"
  | "compare"
  | "confirm"
  | "results";

export type IssueSeverity = "error" | "warning" | "info";

export interface Issue {
  code: string;
  message: string;
  severity: IssueSeverity;
  /** Column/field name when the issue is field-scoped. */
  column?: string;
  /** 1-based data-row number when the issue is row-scoped. */
  row?: number;
}

export type RowStatus = "valid" | "warning" | "invalid";

export interface ReviewRow {
  id: string;
  /** 1-based data-row index (0 for whole-payload items in System A). */
  index: number;
  /** Human label shown in review tables. */
  label: string;
  status: RowStatus;
  issues: Issue[];
  /** Original values before any server-side correction (when available). */
  before?: unknown;
  /** Values after server-side correction (when available). */
  after?: unknown;
  /** Before/after diff payload returned by the server (System A), when present. */
  diff?: unknown;
}

export interface ValidationSummary {
  total: number;
  valid: number;
  warning: number;
  invalid: number;
  /** Rows the server deliberately skipped (System A skipInvalid). */
  skipped?: number;
}

export interface ValidationBatch {
  /** Server-owned batch id (students/staff). Null for System A (revalidated payload). */
  id: string | null;
  /** Server-owned batch code used by the commit endpoint (students/staff). */
  code: string | null;
  /** Staged-batch expiry when the server exposes it. */
  expiresAt?: string | null;
}

export interface ValidationResult {
  rows: ReviewRow[];
  summary: ValidationSummary;
  batch: ValidationBatch | null;
  /** Server-provided mode echo (System A), when applicable. */
  mode?: string;
}

export interface CommitResult {
  ok: boolean;
  /** Server-provided counts/impact. Surfaced verbatim, never fabricated. */
  summary: Record<string, unknown>;
  /** Audit/transaction reference when the server provides one. */
  auditRef?: string | null;
  /** Downloadable artifacts the server actually returns, when present. */
  exports?: {
    original?: string | null;
    corrected?: string | null;
    rejected?: string | null;
  } | null;
  /** True when the server committed the batch (false = refused/partial). */
  committed?: boolean;
  /** Server reason when not committed (VALIDATION_FAILED | NOTHING_TO_COMMIT | ...). */
  reason?: string | null;
  /** Server-side per-item report when the server provides one. */
  report?: unknown;
  /** Server-side written counts when the server provides them. */
  written?: Record<string, number> | null;
}

export interface UploadInput {
  fileName: string;
  contentType: string;
  /** Raw text content (CSV text or JSON text, depending on source). */
  text: string;
}

export interface ParseResult {
  fileName: string;
  /** Structured payload for System A (parsed JSON config). */
  payload?: unknown;
  /** Raw CSV text for Systems B/C (re-sent verbatim to the server validator). */
  csv?: string;
  /** Parsed data rows (CSV) for mapping preview. */
  rows?: Record<string, string>[];
  /** Column headers in file order (CSV). */
  headers?: string[];
  /** True when a header→field mapping decision is required (CSV sources). */
  mappingRequired: boolean;
  /** Current header→canonical-field map (empty until resolved in the map stage). */
  mapping: Record<string, string>;
}

export interface CommitOptions {
  /** System A: commit only valid items, skip invalid ones. */
  skipInvalid?: boolean;
  /** System A validation mode scope. */
  mode?: string;
}

/** Contract every lifecycle adapter implements. One per backend system. */
export interface ImportLifecycle {
  readonly source: ImportSource;
  readonly label: string;
  readonly requiresMapping: boolean;
  /** Canonical fields the source validator reads (drives mapping suggestions). */
  readonly canonicalFields: CanonicalField[];
  parse(input: UploadInput): Promise<ParseResult>;
  validate(parsed: ParseResult, opts?: { skipInvalid?: boolean; mode?: string }): Promise<ValidationResult>;
  commit(parsed: ParseResult, validation: ValidationResult, opts: CommitOptions): Promise<CommitResult>;
}