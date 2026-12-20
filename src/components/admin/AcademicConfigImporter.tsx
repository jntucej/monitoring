"use client";

/**
 * AcademicConfigImporter — reusable JSON bulk importer for regulations,
 * per-semester courses, and faculty assignments.
 *
 * Flow:
 *   1. Paste / upload / load-sample JSON into the editor.
 *   2. Validate  -> POST /api/admin/academic-config/bulk/validate (dry run,
 *                   zero writes) and render a per-item diff preview.
 *   3. Commit    -> POST /api/admin/academic-config/bulk/commit (re-validates
 *                   server-side, writes inside one transaction, audits, flushes
 *                   the catalog cache).
 *
 * The server is the source of truth: the client never trusts its own preview
 * and always sends the raw JSON back for the commit step.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Download,
  FileJson,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import type {
  AcademicImportReport,
  ImportItemReport,
  ImportMode,
} from "@/server/services/academic-config-import";
import { cn } from "@/lib/utils";

interface CommitSuccess {
  committed: true;
  report: AcademicImportReport;
  written: {
    regulations: number;
    courses: number;
    assignments: number;
    policyRules: number;
    bindings: number;
  };
}

interface Props {
  mode: ImportMode;
  title?: string;
  description?: string;
  onCommitted?: () => void;
  /** Initial JSON shown in the editor (optional). */
  initialJson?: string;
  /** Collapse the editor by default (used where import is secondary). */
  defaultCollapsed?: boolean;
}

const ACTION_STYLES: Record<
  ImportItemReport["action"],
  { label: string; className: string }
> = {
  CREATE: { label: "Create", className: "bg-action-success/10 text-action-success" },
  UPDATE: { label: "Update", className: "bg-action-info/10 text-action-info" },
  SKIP: { label: "Skip", className: "bg-bg-elevated text-text-muted" },
  ERROR: { label: "Error", className: "bg-action-danger/10 text-action-danger" },
};

const KIND_LABELS: Record<ImportItemReport["kind"], string> = {
  regulation: "Regulation",
  course: "Course",
  assignment: "Assignment",
};

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function ActionBadge({ action }: { action: ImportItemReport["action"] }) {
  const s = ACTION_STYLES[action];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        s.className,
      )}
    >
      {s.label}
    </span>
  );
}

function ItemRow({ item }: { item: ImportItemReport }) {
  const [open, setOpen] = useState(
    item.action === "ERROR" || item.diff.length > 0,
  );
  const hasDetails =
    item.errors.length > 0 || item.warnings.length > 0 || item.diff.length > 0;

  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => hasDetails && setOpen((v) => !v)}
        className={cn(
          "flex w-full items-start gap-3 px-3 py-3 text-left transition-colors sm:px-4",
          hasDetails ? "hover:bg-bg-elevated/50" : "cursor-default",
        )}
        aria-expanded={hasDetails ? open : undefined}
      >
        <span className="mt-0.5 text-text-muted" aria-hidden="true">
          {hasDetails ? (
            open ? (
              <ChevronDown className="size-4" />
            ) : (
              <ChevronRight className="size-4" />
            )
          ) : (
            <span className="block size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ActionBadge action={item.action} />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              {KIND_LABELS[item.kind]}
            </span>
            <span className="truncate text-sm font-semibold text-text-primary">
              {item.label}
            </span>
          </div>
          {item.key && item.key !== item.label && (
            <p className="mt-0.5 truncate font-mono text-[11px] text-text-muted">
              {item.key}
            </p>
          )}
          {!open && item.errors.length > 0 && (
            <p className="mt-1 line-clamp-1 text-xs text-action-danger">
              {item.errors[0]?.message}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-0.5 text-[11px] text-text-muted">
          {item.errors.length > 0 && (
            <span className="inline-flex items-center gap-1 text-action-danger">
              <CircleAlert className="size-3.5" aria-hidden="true" />
              {item.errors.length}
            </span>
          )}
          {item.warnings.length > 0 && (
            <span className="inline-flex items-center gap-1 text-action-warning">
              <AlertTriangle className="size-3.5" aria-hidden="true" />
              {item.warnings.length}
            </span>
          )}
        </div>
      </button>

      {open && hasDetails && (
        <div className="space-y-3 border-t border-border/60 bg-bg-elevated/30 px-10 py-3 sm:px-12">
          {item.errors.length > 0 && (
            <ul className="space-y-1.5">
              {item.errors.map((e, i) => (
                <li key={i} className="flex gap-2 text-xs text-action-danger">
                  <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <code className="font-mono text-[11px] text-text-secondary">
                      {e.path}
                    </code>{" "}
                    — {e.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {item.warnings.length > 0 && (
            <ul className="space-y-1.5">
              {item.warnings.map((w, i) => (
                <li key={i} className="flex gap-2 text-xs text-action-warning">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <code className="font-mono text-[11px] text-text-secondary">
                      {w.path}
                    </code>{" "}
                    — {w.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {item.diff.length > 0 && (
            <div className="overflow-hidden rounded-lg border border-border bg-bg-surface">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] uppercase tracking-wider text-text-muted">
                    <th className="px-3 py-1.5 font-semibold">Field</th>
                    <th className="px-3 py-1.5 font-semibold">Current</th>
                    <th className="px-3 py-1.5 font-semibold">New</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {item.diff.map((d) => (
                    <tr key={d.field}>
                      <td className="px-3 py-1.5 font-mono text-[11px] text-text-secondary">
                        {d.field}
                      </td>
                      <td className="max-w-[220px] break-words px-3 py-1.5 text-text-muted line-through decoration-action-danger/50">
                        {formatValue(d.from)}
                      </td>
                      <td className="max-w-[220px] break-words px-3 py-1.5 text-text-primary">
                        {formatValue(d.to)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function AcademicConfigImporter({
  mode,
  title = "JSON bulk import",
  description = "Paste or upload a JSON configuration file. Validate first to preview every change before anything is written.",
  onCommitted,
  initialJson = "",
  defaultCollapsed = false,
}: Props) {
  const [text, setText] = useState(initialJson);
  const [fileName, setFileName] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [report, setReport] = useState<AcademicImportReport | null>(null);
  const [commit, setCommit] = useState<CommitSuccess | null>(null);
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [loadingTemplate, setLoadingTemplate] = useState(false);
  const [skipInvalid, setSkipInvalid] = useState(false);
  const [message, setMessage] = useState<{
    tone: "error" | "success" | "info";
    text: string;
  } | null>(null);
  const [filter, setFilter] = useState<"all" | "attention" | "changes">("all");
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parseState = useMemo((): {
    ok: boolean;
    error: string | null;
    payload: unknown;
  } => {
    const trimmed = text.trim();
    if (!trimmed) return { ok: false, error: null, payload: null };
    try {
      return { ok: true, error: null, payload: JSON.parse(trimmed) };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : "Invalid JSON",
        payload: null,
      };
    }
  }, [text]);

  const resetResults = useCallback(() => {
    setReport(null);
    setCommit(null);
    setMessage(null);
  }, []);

  const handleTextChange = (value: string) => {
    setText(value);
    if (report || commit) resetResults();
  };

  const readFile = useCallback((file: File) => {
    if (!file.name.toLowerCase().endsWith(".json") && file.type !== "application/json") {
      setMessage({ tone: "error", text: "Please choose a .json file." });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ tone: "error", text: "File is larger than the 2 MB import limit." });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setText(content);
      setFileName(file.name);
      setReport(null);
      setCommit(null);
      setMessage({ tone: "info", text: `Loaded ${file.name}. Validate to preview changes.` });
    };
    reader.onerror = () => {
      setMessage({ tone: "error", text: "Could not read that file." });
    };
    reader.readAsText(file);
  }, []);

  const loadTemplate = async () => {
    setLoadingTemplate(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/admin/academic-config/template?mode=${encodeURIComponent(mode)}`,
        { headers: getAuthHeaders(), cache: "no-store" },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setMessage({
          tone: "error",
          text: body?.message ?? `Could not load the template (HTTP ${res.status}).`,
        });
        return;
      }
      setText(JSON.stringify(body.data.template, null, 2));
      setFileName("sample-template.json");
      setReport(null);
      setCommit(null);
      setMessage({
        tone: "info",
        text: "Sample template loaded. Edit the sample values, then validate.",
      });
    } catch {
      setMessage({ tone: "error", text: "Network error while loading the template." });
    } finally {
      setLoadingTemplate(false);
    }
  };

  const formatJson = () => {
    if (!parseState.ok) return;
    setText(JSON.stringify(parseState.payload, null, 2));
  };

  const validate = async () => {
    if (!parseState.ok || parseState.payload === null) {
      setMessage({
        tone: "error",
        text: parseState.error
          ? `Invalid JSON: ${parseState.error}`
          : "Paste or upload JSON before validating.",
      });
      return;
    }
    setValidating(true);
    setMessage(null);
    setCommit(null);
    try {
      const res = await fetch("/api/admin/academic-config/bulk/validate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ payload: parseState.payload, mode }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setMessage({
          tone: "error",
          text:
            body?.message ??
            body?.error?.message ??
            `Validation request failed (HTTP ${res.status}).`,
        });
        return;
      }
      const next = body.data as AcademicImportReport;
      setReport(next);
      setFilter(next.ok ? "changes" : "attention");
      setMessage(
        next.ok
          ? {
              tone: "success",
              text: "Validation passed. Review the preview, then commit.",
            }
          : {
              tone: "error",
              text: `${next.summary.errors} validation error${next.summary.errors === 1 ? "" : "s"} found. Fix them, or commit only the valid items.`,
            },
      );
    } catch {
      setMessage({ tone: "error", text: "Network error while validating." });
    } finally {
      setValidating(false);
    }
  };

  const commitChanges = async () => {
    if (!parseState.ok || parseState.payload === null) {
      setMessage({ tone: "error", text: "Nothing to commit." });
      return;
    }
    if (report && !report.ok && !skipInvalid) {
      setMessage({
        tone: "error",
        text: "Fix the validation errors first, or enable “Commit valid items only”.",
      });
      return;
    }
    setCommitting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/academic-config/bulk/commit", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ payload: parseState.payload, mode, skipInvalid }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        const failedReport = body?.details?.report as AcademicImportReport | undefined;
        if (failedReport) setReport(failedReport);
        setMessage({
          tone: "error",
          text:
            body?.message ??
            body?.error?.message ??
            `Commit failed (HTTP ${res.status}).`,
        });
        return;
      }
      const result = body.data as CommitSuccess;
      setCommit(result);
      setReport(result.report);
      setMessage({
        tone: "success",
        text: "Changes committed. The catalog cache has been flushed.",
      });
      onCommitted?.();
    } catch {
      setMessage({ tone: "error", text: "Network error while committing." });
    } finally {
      setCommitting(false);
    }
  };

  const filteredItems = useMemo(() => {
    if (!report) return [];
    if (filter === "attention") {
      return report.items.filter(
        (i) => i.errors.length > 0 || i.warnings.length > 0,
      );
    }
    if (filter === "changes") {
      return report.items.filter((i) => i.action !== "SKIP");
    }
    return report.items;
  }, [report, filter]);

  const pendingCount = useMemo(() => {
    if (!report) return 0;
    return report.items.filter(
      (i) => i.errors.length === 0 && i.action !== "SKIP",
    ).length;
  }, [report]);

  const summary = report?.summary;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-bg-surface shadow-sm">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-action-primary/10 text-action-primary">
            <FileJson className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-text-primary">{title}</h2>
            <p className="mt-0.5 text-xs text-text-secondary">{description}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 self-start rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary sm:self-center"
          aria-expanded={!collapsed}
        >
          {collapsed ? "Open importer" : "Collapse"}
          {collapsed ? (
            <ChevronDown className="size-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3.5 rotate-90" aria-hidden="true" />
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="space-y-4 p-4 sm:p-5">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadTemplate}
              disabled={loadingTemplate}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
            >
              {loadingTemplate ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-3.5" aria-hidden="true" />
              )}
              Load sample
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary"
            >
              <FileUp className="size-3.5" aria-hidden="true" />
              Upload .json
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readFile(f);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={formatJson}
              disabled={!parseState.ok}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-3 py-1.5 text-xs font-semibold text-text-secondary transition-colors hover:text-text-primary disabled:opacity-40"
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              Format
            </button>
            {text && (
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setFileName(null);
                  resetResults();
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-text-muted transition-colors hover:text-text-primary"
              >
                <X className="size-3.5" aria-hidden="true" />
                Clear
              </button>
            )}
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={validate}
                disabled={validating || committing || !parseState.ok}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-primary/40 bg-action-primary/10 px-3 py-1.5 text-xs font-semibold text-action-primary transition-colors hover:bg-action-primary/15 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {validating ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                )}
                {validating ? "Validating…" : "Validate"}
              </button>
              <button
                type="button"
                onClick={commitChanges}
                disabled={
                  committing ||
                  validating ||
                  !parseState.ok ||
                  !report ||
                  (report.summary.errors > 0 && !skipInvalid) ||
                  pendingCount === 0
                }
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-action-primary px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-action-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {committing ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-3.5" aria-hidden="true" />
                )}
                {committing
                  ? "Committing…"
                  : pendingCount > 0
                    ? `Commit ${pendingCount} change${pendingCount === 1 ? "" : "s"}`
                    : "Commit"}
              </button>
            </div>
          </div>

          {/* Editor */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) readFile(f);
            }}
            className={cn(
              "relative overflow-hidden rounded-xl border transition-colors",
              dragging
                ? "border-action-primary bg-action-primary/5"
                : parseState.error
                  ? "border-action-danger/50"
                  : "border-border",
            )}
          >
            <div className="flex items-center justify-between border-b border-border bg-bg-elevated/60 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                <FileJson className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{fileName ?? "config.json"}</span>
              </div>
              <span className="shrink-0 text-[11px] tabular-nums text-text-muted">
                {text.length.toLocaleString()} chars · mode {mode}
              </span>
            </div>
            <textarea
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              placeholder={'{\n  "regulations": [],\n  "courses": [],\n  "assignments": []\n}'}
              aria-label="Academic configuration JSON"
              className="min-h-[280px] w-full resize-y bg-bg-surface p-3 font-mono text-xs leading-relaxed text-text-primary placeholder:text-text-muted/60 focus:outline-none"
            />
            {parseState.error && (
              <div className="flex items-start gap-2 border-t border-action-danger/30 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
                <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                <span>Invalid JSON: {parseState.error}</span>
              </div>
            )}
          </div>

          {/* Message banner */}
          {message && (
            <div
              role={message.tone === "error" ? "alert" : "status"}
              className={cn(
                "flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium",
                message.tone === "error"
                  ? "border-action-danger/30 bg-action-danger/10 text-action-danger"
                  : message.tone === "success"
                    ? "border-action-success/30 bg-action-success/10 text-action-success"
                    : "border-action-info/30 bg-action-info/10 text-action-info",
              )}
            >
              {message.tone === "error" ? (
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              )}
              <span>{message.text}</span>
            </div>
          )}

          {/* Commit result */}
          {commit?.written && (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-action-success/30 bg-action-success/5 p-3 sm:grid-cols-5">
              {[
                { label: "Regulations", value: commit.written.regulations },
                { label: "Courses", value: commit.written.courses },
                { label: "Assignments", value: commit.written.assignments },
                { label: "Policy rules", value: commit.written.policyRules },
                { label: "Bindings", value: commit.written.bindings },
              ].map((w) => (
                <div key={w.label} className="rounded-lg bg-bg-surface/70 px-3 py-2">
                  <p className="text-lg font-bold tabular-nums text-text-primary">
                    {w.value}
                  </p>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                    {w.label}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Validation report */}
          {report && summary && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  {
                    label: "Total",
                    value: summary.total,
                    tone: "text-text-primary",
                  },
                  {
                    label: "Create",
                    value:
                      summary.regulations.create +
                      summary.courses.create +
                      summary.assignments.create,
                    tone: "text-action-success",
                  },
                  {
                    label: "Update",
                    value:
                      summary.regulations.update +
                      summary.courses.update +
                      summary.assignments.update,
                    tone: "text-action-info",
                  },
                  {
                    label: "Skip",
                    value: summary.assignments.skip,
                    tone: "text-text-muted",
                  },
                  {
                    label: "Errors",
                    value: summary.errors,
                    tone:
                      summary.errors > 0
                        ? "text-action-danger"
                        : "text-text-muted",
                  },
                  {
                    label: "Warnings",
                    value: summary.warnings,
                    tone:
                      summary.warnings > 0
                        ? "text-action-warning"
                        : "text-text-muted",
                  },
                ].map((chip) => (
                  <div
                    key={chip.label}
                    className="flex items-baseline gap-1.5 rounded-lg border border-border bg-bg-elevated/50 px-3 py-1.5"
                  >
                    <span className={cn("text-sm font-bold tabular-nums", chip.tone)}>
                      {chip.value}
                    </span>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                      {chip.label}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={validate}
                  disabled={validating}
                  className="ml-auto inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
                >
                  <RefreshCw
                    className={cn("size-3.5", validating && "animate-spin")}
                    aria-hidden="true"
                  />
                  Re-validate
                </button>
              </div>

              {summary.errors > 0 && !commit && (
                <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-action-warning/30 bg-action-warning/5 px-3 py-2.5 text-xs text-text-secondary">
                  <input
                    type="checkbox"
                    checked={skipInvalid}
                    onChange={(e) => setSkipInvalid(e.target.checked)}
                    className="mt-0.5 size-4 accent-[var(--action-primary)]"
                  />
                  <span>
                    <span className="font-semibold text-text-primary">
                      Commit valid items only
                    </span>{" "}
                    — skip the{" "}
                    {report.items.filter((i) => i.errors.length > 0).length} invalid
                    item(s) and write {pendingCount} valid change(s). Leave unchecked
                    to require a fully clean batch.
                  </span>
                </label>
              )}

              {/* Filters + items */}
              <div className="overflow-hidden rounded-xl border border-border">
                <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-bg-elevated/40 px-3 py-2">
                  {(
                    [
                      { id: "all", label: `All (${report.items.length})` },
                      {
                        id: "attention",
                        label: `Needs attention (${report.items.filter((i) => i.errors.length > 0 || i.warnings.length > 0).length})`,
                      },
                      {
                        id: "changes",
                        label: `Changes (${report.items.filter((i) => i.action !== "SKIP").length})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors",
                        filter === f.id
                          ? "bg-bg-surface text-text-primary shadow-sm"
                          : "text-text-muted hover:text-text-primary",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                {filteredItems.length === 0 ? (
                  <p className="p-6 text-center text-sm text-text-muted">
                    No items match this filter.
                  </p>
                ) : (
                  <ul className="max-h-[520px] overflow-y-auto">
                    {filteredItems.map((item) => (
                      <ItemRow key={`${item.kind}:${item.key}:${item.index}`} item={item} />
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
