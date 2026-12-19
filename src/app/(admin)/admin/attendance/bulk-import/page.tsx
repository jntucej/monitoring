"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import { Upload, FileSpreadsheet, Download, Loader2, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";


/**
 * Admin → Attendance → Bulk Import.
 *
 * CSV entry of bulk attendance records for a given date. Each row is a
 * roll / person id + IN/OUT + optional gate. Existing records for the same
 * roll+date are marked "skipped" (never overwritten).
 */

const ATTENDANCE_TEMPLATE = `ROLL,GATE,STATUS,NOTES
24JJ1A0501,Main Gate A,IN,Present
24JJ2B0774,East Gate,OUT,Exited
23JJ3C0112,Main Gate B,IN,`;

export default function AdminAttendanceBulkImportPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [csvText, setCsvText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ created: number; skipped: number; failed: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => setCsvText((ev.target?.result as string) || "");
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([ATTENDANCE_TEMPLATE], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "attendance_template.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSubmit = async () => {
    if (!csvText.trim() || !date) {
      setErrorMsg("Pick a date and paste/upload a CSV first.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const lines = csvText.split(/\r?\n/).filter((l) => l.trim());
      const [headerLine, ...dataLines] = lines;
      const header = headerLine.split(",").map((h) => h.trim().toLowerCase());
      const idx = (name: string) => header.indexOf(name);
      const rollIdx = idx("roll");
      const gateIdx = idx("gate");
      const statusIdx = idx("status");
      const notesIdx = idx("notes");
      if (rollIdx < 0 || statusIdx < 0) {
        throw new Error("CSV must contain at least roll and status columns");
      }
      const records = dataLines.map((line, i) => {
        const cols = line.split(",").map((c) => c.trim());
        const status = (cols[statusIdx] || "").toUpperCase();
        if (!["IN", "OUT", "ENTRY", "EXIT"].includes(status)) {
          throw new Error(`Row ${i + 2}: status must be IN/OUT/ENTRY/EXIT`);
        }
        return {
          roll: cols[rollIdx],
          location_name: gateIdx >= 0 ? cols[gateIdx] || null : null,
          direction: status === "IN" || status === "ENTRY" ? "IN" : "OUT",
          date,
          reason: notesIdx >= 0 ? cols[notesIdx] || "bulk-import" : "bulk-import",
          source: "bulk-import",
        };
      });
      const res = await fetch("/api/attendance_records", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ records }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        const msg =
          (typeof json?.error === "string" ? json.error : json?.error?.message) ||
          `Import failed (HTTP ${res.status})`;
        throw new Error(msg);
      }
      setResult({
        created: Number(json?.created ?? json?.data?.created ?? records.length),
        skipped: Number(json?.skipped ?? json?.data?.skipped ?? 0),
        failed:  Number(json?.failed  ?? json?.data?.failed  ?? 0),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Network error.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Import attendance entries for a date from CSV. Existing roll+date pairs are skipped."
        why="Errors in the import surface as flagged rows before the data is committed — review them first."
        contextLabel="Import attendance entries for a date from CSV. Existing roll+date pairs are skipped."
        statusSummary="Review current import attendance entries for a date from csv. existing roll+date pairs are skipped. state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader
        title="Bulk Attendance"
        subtitle="Import attendance entries for a date from CSV. Existing roll+date pairs are skipped."
      />
      <WidgetBoundary title="Bulk Attendance Entry">
        <div className="space-y-4">
          <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-semibold text-text-primary">CSV Attendance Entry</h3>
              <p className="mt-0.5 text-xs text-text-muted">
                One row per person: roll, gate, IN/OUT, notes.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 text-sm font-semibold text-text-primary hover:bg-bg-elevated"
            >
              <Download className="size-4 text-text-muted" aria-hidden="true" />
              Attendance template
            </button>
          </div>

          {errorMsg && (
            <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-action-danger/25 bg-action-danger/10 p-3 text-sm text-action-danger">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && (
            <div className="surface-card p-4" role="status">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-muted">Result</p>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Created</span>
                  <p className="text-lg font-bold tabular-nums text-action-success">{result.created}</p>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Skipped</span>
                  <p className="text-lg font-bold tabular-nums text-action-info">{result.skipped}</p>
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-text-muted">Failed</span>
                  <p className="text-lg font-bold tabular-nums text-action-danger">{result.failed}</p>
                </div>
              </div>
            </div>
          )}

          <div className="surface-card space-y-4 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="bulk-attendance-date" className="text-xs font-bold uppercase tracking-wider text-text-muted">
                Date
              </label>
              <input
                id="bulk-attendance-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:w-auto"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="bulk-attendance-csv" className="block text-xs font-bold uppercase tracking-wider text-text-muted">
                CSV input
              </label>
              <textarea
                id="bulk-attendance-csv"
                rows={5}
                value={csvText}
                onChange={(e) => {
                  setCsvText(e.target.value);
                  setResult(null);
                  setErrorMsg(null);
                }}
                placeholder="Paste attendance CSV, or upload a .csv file"
                className="min-h-28 w-full rounded-lg border border-border bg-bg-surface p-3 font-mono text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
              />
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-action-primary/25 bg-action-primary/10 px-3 text-sm font-semibold text-action-primary hover:bg-action-primary/15">
                <Upload className="size-4" aria-hidden="true" />
                Upload .csv
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || !csvText.trim()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-transparent bg-action-primary px-4 text-sm font-semibold text-white hover:bg-action-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <FileSpreadsheet className="size-4" aria-hidden="true" />
                )}
                Submit
              </button>
            </div>
          </div>
        </div>
      </WidgetBoundary>

      <DrillDownNav links={[
        { href: "/admin/overview", label: "Overview" },
        { href: "/admin/attendance", label: "Attendance" },
        { href: "/admin/faculty", label: "Faculty" },
        { href: "/admin/classes", label: "Classes" },
        { href: "/admin/audit-logs", label: "Audit Logs" },
      ]} />
    </div>
  );
}
