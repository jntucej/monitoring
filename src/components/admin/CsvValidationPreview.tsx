"use client";
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Loader2,
  Download,
  KeyRound,
} from "lucide-react";
import { useState } from "react";

interface CsvRow {
  row: number;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  uniqueId?: string | null;
  employeeId?: string | null;
  department?: string | null;
}
interface CsvRowIssue {
  row: number;
  field?: string | null;
  message: string;
}
interface CsvValidationResult {
  validRows: number;
  invalidRows: number;
  rows: CsvRow[];
  errors: CsvRowIssue[];
  warnings: CsvRowIssue[];
}

// Per-row commit outcomes from /api/users/bulk/commit (BulkImportReport rows).
type ReportRowStatus = "imported" | "skipped" | "invalid";
interface ReportRow {
  row: number;
  roll?: string | null;
  name?: string | null;
  email?: string | null;
  status: ReportRowStatus;
  reason?: string;
}
interface OnboardingCredential {
  row: number;
  roll: string | null;
  password: string;
  pin: string;
}
interface CsvCommitResult {
  success: boolean;
  importedCount: number;
  failedCount: number;
  skipped?: number;
  errors: Array<{ row: number; error: string }>;
  total?: number;
  created?: number;
  updated?: number;
  failed?: number;
  /** BulkImportReport from runBulkImport (per-row outcomes). */
  report?: {
    totalRows?: number;
    imported?: number;
    skipped?: number;
    invalid?: number;
    rows?: ReportRow[];
  };
  /** One-time credentials for newly imported users (password + PIN). */
  onboardingCredentials?: OnboardingCredential[];
  /** One-shot web bootstrap enrollment codes. */
  bootstrapCodes?: Array<{ row: number; roll: string | null; code: string }>;
}

function downloadBlob(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvEscape(v: unknown): string {
  const s = String(v ?? "");
  return s.includes(",") || s.includes('"') || s.includes("\n") ? `"${s.replace(/"/g, '""')}"` : s;
}

export interface CsvValidationPreviewProps {
  validationResult: CsvValidationResult | null;
  commitResult: CsvCommitResult | null;
  committing: boolean;
  skipErrors: boolean;
  setSkipErrors: (v: boolean) => void;
  onCommit: () => void;
}

export function CsvValidationPreview({
  validationResult,
  commitResult,
  committing,
  skipErrors,
  setSkipErrors,
  onCommit,
}: CsvValidationPreviewProps) {
  const [showCreds, setShowCreds] = useState(false);

  if (!validationResult && !commitResult) return null;

  const reportRows: ReportRow[] = commitResult?.report?.rows ?? [];
  const creds: OnboardingCredential[] = commitResult?.onboardingCredentials ?? [];
  const bootstrap: Array<{ row: number; roll: string | null; code: string }> =
    commitResult?.bootstrapCodes ?? [];

  function exportReportCsv() {
    if (!commitResult) return;
    const credsByRow = new Map(creds.map((c) => [c.row, c]));
    const bootByRow = new Map(bootstrap.map((b) => [b.row, b]));
    const header = [
      "row",
      "roll",
      "name",
      "email",
      "status",
      "reason",
      "generated_password",
      "generated_pin",
      "bootstrap_code",
    ].join(",");
    const lines = reportRows.map((r) => {
      const c = credsByRow.get(r.row);
      const b = bootByRow.get(r.row);
      return [
        csvEscape(r.row),
        csvEscape(r.roll ?? ""),
        csvEscape(r.name ?? ""),
        csvEscape(r.email ?? ""),
        csvEscape(r.status),
        csvEscape(r.reason ?? ""),
        c ? csvEscape(c.password) : "",
        c ? csvEscape(c.pin) : "",
        b ? csvEscape(b.code) : "",
      ].join(",");
    });
    downloadBlob(
      `student-import-report-${Date.now()}.csv`,
      [header, ...lines].join("\n"),
      "text/csv;charset=utf-8"
    );
  }

  function exportInvalidRows() {
    if (!validationResult) return;
    const header = ["row", "name", "email", "role", "unique_id", "errors", "warnings"].join(",");
    const lines = validationResult.rows
      .filter((r) => {
        const hasErr = validationResult.errors.some((e) => e.row === r.row);
        return hasErr;
      })
      .map((r) => {
        const errs = validationResult.errors
          .filter((e) => e.row === r.row)
          .map((e) => e.message)
          .join(" | ");
        const warns = validationResult.warnings
          .filter((w) => w.row === r.row)
          .map((w) => w.message)
          .join(" | ");
        return [
          csvEscape(r.row),
          csvEscape(r.name ?? ""),
          csvEscape(r.email ?? ""),
          csvEscape(r.role ?? ""),
          csvEscape(r.uniqueId ?? ""),
          csvEscape(errs),
          csvEscape(warns),
        ].join(",");
      });
    downloadBlob(
      `student-invalid-rows-${Date.now()}.csv`,
      [header, ...lines].join("\n"),
      "text/csv;charset=utf-8"
    );
  }

  return (
    <div className="space-y-4">
      {validationResult && (
        <div className="surface-card bg-bg-base p-5 space-y-4">
          <div className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-semibold text-text-primary">Dry-Run Preview</span>
              <span className="surface-card px-2 py-0.5 text-xs font-medium bg-emerald-500/10 text-action-success">
                {validationResult.validRows} Valid
              </span>
              {validationResult.invalidRows > 0 && (
                <span className="surface-card px-2 py-0.5 text-xs font-medium bg-red-500/10 text-red-500">
                  {validationResult.invalidRows} Errors
                </span>
              )}
            </div>
            <div className="flex items-center gap-3">
              {validationResult.invalidRows > 0 && (
                <label className="flex items-center gap-1.5 text-xs text-text-secondary cursor-pointer">
                  <input
                    type="checkbox"
                    checked={skipErrors}
                    onChange={(e) => setSkipErrors(e.target.checked)}
                    className="rounded border-border text-[var(--primary)]"
                  />
                  <span>Skip errors</span>
                </label>
              )}
              {validationResult.invalidRows > 0 && (
                <button
                  onClick={exportInvalidRows}
                  className="surface-card flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated text-text-secondary"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export invalid
                </button>
              )}
              <button
                onClick={onCommit}
                disabled={committing || (validationResult.validRows === 0 && !skipErrors)}
                className="surface-card flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-action-success text-white hover:bg-action-success disabled:opacity-50 transition"
              >
                {committing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowRight className="w-3.5 h-3.5" />
                )}
                Commit ({validationResult.validRows} Rows)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-80 border border-border rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--surface-sunken)] text-text-secondary sticky top-0 font-medium">
                <tr>
                  <th className="p-2.5">Row</th>
                  <th className="p-2.5">Name</th>
                  <th className="p-2.5">Email</th>
                  <th className="p-2.5">Role</th>
                  <th className="p-2.5">ID / Dept</th>
                  <th className="p-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                {validationResult.rows.map((r) => {
                  const rowErrors = validationResult.errors.filter((e) => e.row === r.row);
                  const rowWarns = validationResult.warnings.filter((w) => w.row === r.row);
                  const isOk = rowErrors.length === 0;
                  return (
                    <tr key={r.row} className={isOk ? "hover:bg-[var(--surface-sunken)]/50" : "bg-red-500/5"}>
                      <td className="p-2.5 text-text-muted">#{r.row}</td>
                      <td className="p-2.5 font-sans font-medium text-text-primary">{r.name || "—"}</td>
                      <td className="p-2.5 text-text-secondary">{r.email}</td>
                      <td className="p-2.5 uppercase font-bold text-xs">{r.role}</td>
                      <td className="p-2.5 text-text-secondary">
                        {r.uniqueId || r.employeeId || r.department || "—"}
                      </td>
                      <td className="p-2.5 font-sans">
                        {isOk ? (
                          <div className="flex items-center gap-1 text-action-success font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Valid</span>
                          </div>
                        ) : (
                          <div className="space-y-0.5">
                            {rowErrors.map((err, idx) => (
                              <div key={idx} className="flex items-center gap-1 text-red-500 text-xs">
                                <XCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>{err.message}</span>
                              </div>
                            ))}
                          </div>
                        )}
                        {rowWarns.map((w, idx) => (
                          <div key={idx} className="flex items-center gap-1 text-action-warning text-xs">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{w.message}</span>
                          </div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {commitResult && (
        <div className="surface-card bg-emerald-500/5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-action-success">
              <CheckCircle2 className="w-5 h-5" />
              <h4 className="font-semibold text-sm">Bulk Import Report</h4>
            </div>
            <button
              onClick={exportReportCsv}
              className="surface-card flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated text-text-secondary"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV report
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="surface-card p-3 bg-bg-base">
              <span className="text-xs text-text-muted uppercase font-semibold">Total</span>
              <p className="text-lg font-bold text-text-primary">
                {commitResult.report?.totalRows ?? commitResult.total}
              </p>
            </div>
            <div className="surface-card p-3 bg-bg-base">
              <span className="text-xs text-action-success uppercase font-semibold">Imported</span>
              <p className="text-lg font-bold text-action-success">
                {commitResult.report?.imported ?? commitResult.created ?? commitResult.importedCount}
              </p>
            </div>
            <div className="surface-card p-3 bg-bg-base">
              <span className="text-xs text-sky-500 uppercase font-semibold">Skipped</span>
              <p className="text-lg font-bold text-sky-500">
                {commitResult.report?.skipped ?? commitResult.skipped ?? 0}
              </p>
            </div>
            <div className="surface-card p-3 bg-bg-base">
              <span className="text-xs text-red-500 uppercase font-semibold">Failed</span>
              <p className="text-lg font-bold text-red-500">
                {commitResult.report?.invalid ?? commitResult.failedCount}
              </p>
            </div>
          </div>

          {/* Per-row outcome table */}
          {reportRows.length > 0 && (
            <div className="overflow-x-auto max-h-64 border border-border rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-sunken)] text-text-secondary sticky top-0 font-medium">
                  <tr>
                    <th className="p-2.5">Row</th>
                    <th className="p-2.5">Roll</th>
                    <th className="p-2.5">Name</th>
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Reason / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {reportRows.map((r) => (
                    <tr key={r.row}>
                      <td className="p-2.5 text-text-muted">#{r.row}</td>
                      <td className="p-2.5 font-mono">{r.roll || "—"}</td>
                      <td className="p-2.5">{r.name || "—"}</td>
                      <td className="p-2.5">
                        <span
                          className={
                            r.status === "imported"
                              ? "text-action-success font-medium"
                              : r.status === "skipped"
                              ? "text-sky-500 font-medium"
                              : "text-red-500 font-medium"
                          }
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="p-2.5 text-text-secondary">{r.reason || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* One-time credentials */}
          {creds.length > 0 && (
            <div className="space-y-2">
              <button
                onClick={() => setShowCreds((s) => !s)}
                className="flex items-center gap-1.5 text-sm text-text-secondary underline"
              >
                <KeyRound className="w-4 h-4" />
                {showCreds ? "Hide" : "Show"} one-time credentials ({creds.length})
              </button>
              {showCreds && (
                <div className="overflow-x-auto border border-border rounded-lg max-h-60">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--surface-sunken)] text-text-secondary font-medium">
                      <tr>
                        <th className="p-2.5">Roll</th>
                        <th className="p-2.5">Password (one-time)</th>
                        <th className="p-2.5">PIN (one-time)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] font-mono">
                      {creds.map((c) => (
                        <tr key={c.row}>
                          <td className="p-2.5">{c.roll}</td>
                          <td className="p-2.5 text-action-success">{c.password}</td>
                          <td className="p-2.5 text-action-success">{c.pin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-xs text-text-muted p-2.5">
                    Hand these to the student — they must change the password on first login.
                    Credentials are not re-served by any other endpoint.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
