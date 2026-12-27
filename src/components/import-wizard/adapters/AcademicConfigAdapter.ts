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
import { createJsonClient, type JsonClient } from "./http";

/**
 * System A — Unified Academic Configuration (payload-based, no batchCode).
 *
 * Flow: parse JSON → dry-run /bulk/validate (zero writes) → re-validate +
 * commit /bulk/commit (transactional upsert + audit + cache flush).
 *
 * The commit re-sends the SERVER-VALIDATED payload (never locally edited rows)
 * and the server re-runs validation before committing. There is no client-only
 * correction path and no batch to expire.
 */
export class AcademicConfigAdapter implements ImportLifecycle {
  readonly source = "academic-config" as const;
  readonly label = "Academic configuration";
  readonly requiresMapping = false;
  readonly canonicalFields: CanonicalField[] = [];

  constructor(private readonly http: JsonClient = createJsonClient()) {}

  async parse(input: UploadInput): Promise<ParseResult> {
    let payload: unknown;
    try {
      payload = JSON.parse(input.text);
    } catch {
      throw new Error("The file is not valid JSON.");
    }
    if (payload === null || typeof payload !== "object") {
      throw new Error("Academic configuration must be a JSON object or array.");
    }
    return {
      fileName: input.fileName,
      payload,
      mappingRequired: false,
      mapping: {},
    };
  }

  async validate(
    parsed: ParseResult,
    opts: { skipInvalid?: boolean; mode?: string } = {},
  ): Promise<ValidationResult> {
    const res = await this.http.post("/api/admin/academic-config/bulk/validate", {
      payload: parsed.payload,
      mode: opts.mode ?? "all",
      skipInvalid: opts.skipInvalid ?? false,
    });
    if (!res.ok || res.body?.success === false) {
      throw new Error(res.errorMessage ?? `Validation failed (HTTP ${res.status})`);
    }
    const data = res.body.data ?? res.body;
    const items: any[] = Array.isArray(data?.items) ? data.items : [];
    const rows: ReviewRow[] = [];
    let skipped = 0;
    for (const [i, it] of items.entries()) {
      const errors = Array.isArray(it?.errors) ? it.errors : [];
      const warnings = Array.isArray(it?.warnings) ? it.warnings : [];
      if (it?.action === "SKIP") skipped += 1;
      const status = errors.length > 0 ? "invalid" : warnings.length > 0 ? "warning" : "valid";
      const issues = [
        ...errors.map((e: any) => ({
          code: `${it?.kind ?? "item"}:error`,
          message: e?.message ?? "Validation error",
          severity: "error" as const,
          column: e?.path,
        })),
        ...warnings.map((w: any) => ({
          code: `${it?.kind ?? "item"}:warning`,
          message: w?.message ?? "Warning",
          severity: "warning" as const,
          column: w?.path,
        })),
      ];
      rows.push({
        id: `${it?.kind ?? "item"}:${it?.index ?? i}`,
        index: it?.index ?? i,
        label: it?.label ?? it?.key ?? `Item ${i + 1}`,
        status,
        issues,
        diff: it?.diff,
      });
    }
    const summary = {
      total: rows.length,
      valid: rows.filter((r) => r.status === "valid").length,
      warning: rows.filter((r) => r.status === "warning").length,
      invalid: rows.filter((r) => r.status === "invalid").length,
      skipped,
    };
    return {
      rows,
      summary,
      batch: null,
      mode: opts.mode ?? "all",
    };
  }

  async commit(
    parsed: ParseResult,
    _validation: ValidationResult,
    opts: CommitOptions = {},
  ): Promise<CommitResult> {
    const res = await this.http.post("/api/admin/academic-config/bulk/commit", {
      payload: parsed.payload,
      mode: opts.mode ?? "all",
      skipInvalid: opts.skipInvalid ?? false,
    });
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
      summary: (data?.summary as Record<string, unknown>) ?? {},
      auditRef: data?.auditRef ?? data?.transactionId ?? null,
      exports: null,
    };
  }
}