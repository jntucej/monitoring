import type {
  CanonicalField,
} from "../mapping";
import type { CanonicalField } from "../mapping";
import type {
  CommitResult,
  CommitOptions,
  ImportLifecycle,
  ParseResult,
  ReviewRow,
  UploadInput,
  ValidationResult,
} from "../shared/types";
import { parseCsv } from "@/lib/csv-parse";
import { extractHeaders } from "./csv";
import { createJsonClient, type JsonClient } from "./http";

export interface RowAdapterConfig {
  /** "students" | "staff" — selects the /api/admin/imports/{kind} routes. */
  kind: "students" | "staff";
  /** Canonical fields the server validator reads (drives mapping suggestions). */
  canonicalFields: CanonicalField[];
  /** Identifier/label used in the parse step. */
  idField: string;
  nameField: string;
}

/**
 * Systems B/C — Student & Staff CSV/JSON imports.
 *
 * Flow: parse CSV/JSON → map (CSV) → server-side /validate (stages into
 * import_batches + import_batch_rows; quarantines errors, no domain writes) →
 * server-owned /commit with the batchCode (commits VALID+WARNING in one atomic
 * transaction, ERROR rows stay quarantined, emits outbox events).
 *
 * The commit NEVER resends rows — it references the server-owned batchCode.
 * Ownership/expiration/idempotency are enforced by the server; the client does
 * not probe status and never restores expired/committed batches.
 */
export abstract class RowImportAdapter implements ImportLifecycle {
  readonly abstract source: "students" | "staff";
  readonly requiresMapping = true;
  protected readonly cfg: RowAdapterConfig;

  constructor(cfg: RowAdapterConfig, private readonly http: JsonClient = createJsonClient()) {
    this.cfg = cfg;
  }

  get label(): string {
    return this.kind === "students" ? "Students" : "Staff";
  }

  get canonicalFields(): CanonicalField[] {
    return this.cfg.canonicalFields;
  }

  protected get kind(): "students" | "staff" {
    return this.cfg.kind;
  }

  async parse(input: UploadInput): Promise<ParseResult> {
    // JSON array is supported and maps 1:1 (no column mapping needed).
    if (input.text.trim().startsWith("{") || input.text.trim().startsWith("[")) {
      try {
        const parsed = JSON.parse(input.text);
        if (Array.isArray(parsed)) {
          const headers = dedupe([
            ...new Set(parsed.flatMap((r) => Object.keys(r ?? {}))),
          ]);
          return {
            fileName: input.fileName,
            rows: parsed,
            headers,
            mappingRequired: false,
            mapping: {},
          };
        }
      } catch {
        /* fall through to CSV */
      }
    }
    // Canonical parser (src/lib/csv-parse.ts) is the single source of quoting /
    // row-splitting rules; headers are recovered with matching quote handling so
    // they line up 1:1 with the parsed record keys.
    const rows = await parseCsv(input.text);
    const headers = extractHeaders(input.text);
    return {
      fileName: input.fileName,
      csv: input.text,
      rows,
      headers,
      mappingRequired: true,
      mapping: {},
    };
  }

  async validate(
    parsed: ParseResult,
    _opts: { skipInvalid?: boolean; mode?: string } = {},
  ): Promise<ValidationResult> {
    const body =
      parsed.csv !== undefined
        ? { csv: parsed.csv }
        : { json: parsed.rows };
    const res = await this.http.post(`/api/admin/imports/${this.kind}/validate`, body);
    if (!res.ok || res.body?.success === false) {
      throw new Error(res.errorMessage ?? `Validation failed (HTTP ${res.status})`);
    }
    const data = res.body.data ?? res.body;
    const batchId = data?.batchId ?? data?.batchCode ?? null;
    const rows: ReviewRow[] = (Array.isArray(data?.rows) ? data.rows : []).map((r: any, i: number) => {
      const status = r?.status === "ERROR" ? "invalid" : r?.status === "WARNING" ? "warning" : "valid";
      const errors: string[] = Array.isArray(r?.errors) ? r.errors : [];
      const warnings: string[] = Array.isArray(r?.warnings) ? r.warnings : [];
      const errorCodes: string[] = Array.isArray(r?.error_codes) ? r.error_codes : Array.isArray(r?.errorCodes) ? r.errorCodes : [];
      const warningCodes: string[] = Array.isArray(r?.warning_codes) ? r.warning_codes : Array.isArray(r?.warningCodes) ? r.warningCodes : [];
      const issues = [
        ...errors.map((m: string, idx: number) => ({
          code: errorCodes[idx] ?? "ERROR",
          message: m,
          severity: "error" as const,
          row: r?.rowNo ?? i + 1,
        })),
        ...warnings.map((m: string, idx: number) => ({
          code: warningCodes[idx] ?? "WARNING",
          message: m,
          severity: "warning" as const,
          row: r?.rowNo ?? i + 1,
        })),
      ];
      const originalRow = parsed.rows?.[Math.max(0, (r?.rowNo ?? i + 1) - 1)];
      return {
        id: `row:${r?.rowNo ?? i + 1}`,
        index: r?.rowNo ?? i + 1,
        label: r?.roll ?? r?.name ?? r?.[this.cfg.idField] ?? `Row ${r?.rowNo ?? i + 1}`,
        status,
        issues,
        before: originalRow,
      };
    });
    return {
      rows,
      summary: {
        total: data?.total ?? rows.length,
        valid: data?.valid ?? rows.filter((r) => r.status === "valid").length,
        warning: data?.warning ?? rows.filter((r) => r.status === "warning").length,
        invalid: data?.error ?? rows.filter((r) => r.status === "invalid").length,
        skipped: 0,
      },
      batch: {
        id: batchId,
        code: batchId,
        expiresAt: null,
      },
    };
  }

  async commit(
    _parsed: ParseResult,
    validation: ValidationResult,
    _opts: CommitOptions = {},
  ): Promise<CommitResult> {
    const batchCode = validation.batch?.code;
    if (!batchCode) {
      throw new Error("No staged batch is available to commit. Re-run validation.");
    }
    const res = await this.http.post(`/api/admin/imports/${this.kind}/commit`, { batchCode });
    if (!res.ok || res.body?.success === false) {
      throw new Error(res.errorMessage ?? `Commit failed (HTTP ${res.status})`);
    }
    const data = res.body.data ?? res.body;
    return {
      ok: data?.ok !== false && res.ok,
      committed: data?.committed !== false,
      reason: data?.reason ?? null,
      report: data?.report ?? null,
      written: data?.written ?? null,
      summary: data ?? {},
      auditRef: data?.auditRef ?? null,
      exports: null,
    };
  }

  /** Resolve a header→canonical mapping against this source's canonical fields. */
  protected canonicalFields(): CanonicalField[] {
    return this.cfg.canonicalFields;
  }
}

function dedupe(values: string[]): string[] {
  return [...new Set(values)];
}