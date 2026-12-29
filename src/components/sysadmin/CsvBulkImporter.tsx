"use client";
import { errMsg } from "@/lib/err-msg";

import { useState, useRef } from "react";
import { Upload, FileSpreadsheet, Download, Loader2, ShieldAlert } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { CsvValidationPreview } from "./CsvValidationPreview";

const SAMPLE_CSV = `NAME OF THE STUDENT,EMAIL ID,role,H.T NO.,COURSE,DEPARTMENT ID,DEPARTMENT,FATHER NAME,DOB,PHONE NUMBER,LAND LINE 0R PARENT NUMBER,GENDER\nJohn Doe,john.doe@college.edu,student,22JJ1A0501,CSE,,CSE,Robert Doe,2005-01-01,+919****3211,040-123456,Male`;

export interface CsvBulkImporterProps {
  presetDepartment?: { code?: string; numeric_code?: string; name?: string };
  title?: string;
  subtitle?: string;
  sampleCsv?: string;
  templateFilename?: string;
  placeholder?: string;
  footerText?: string;
}

const DEFAULT_SAMPLE_CSV = `NAME OF THE STUDENT,EMAIL ID,role,H.T NO.,COURSE,DEPARTMENT ID,DEPARTMENT,FATHER NAME,DOB,PHONE NUMBER,LAND LINE 0R PARENT NUMBER,GENDER\nJohn Doe,john.doe@college.edu,student,22JJ1A0501,CSE,,CSE,Robert Doe,2005-01-01,+919****3211,040-123456,Male`;

export function CsvBulkImporter({
  presetDepartment,
  title = "CSV Bulk User Provisioning",
  subtitle = "Two-phase validation checking relational integrity, IDs, and gates.",
  sampleCsv = DEFAULT_SAMPLE_CSV,
  templateFilename = "users_template.csv",
  placeholder = "Paste CSV: email,name,role,unique_id,...",
  footerText = "Roles: student, faculty, staff, principal, operator, sysadmin, parent, worker"
}: CsvBulkImporterProps) {
const api = useApi();

  const [csvText, setCsvText] = useState("");
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [validationResult, setValidationResult] = useState<any>(null);
  const [commitResult, setCommitResult] = useState<any>(null);
  const [skipErrors, setSkipErrors] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setValidationResult(null);
    setCommitResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => setCsvText((ev.target?.result as string) || "");
    reader.readAsText(file);
  };

  const handleDownloadTemplate = () => {
    // If a preset department is provided (from the branch inspector), use its
    // exact import key in the template header + sample row so the ID matches.
    const lines = sampleCsv.split("\n");
    const header = lines[0];
    const sampleRow = lines.length > 1 ? lines[lines.length - 1] : "";
    const csv = header + "\n" + sampleRow;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", templateFilename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleValidate = async () => {
    if (!csvText.trim()) return setErrorMsg("Paste or upload CSV first");
    setValidating(true);
    setErrorMsg(null);
    setValidationResult(null);
    setCommitResult(null);
    try {
      const res = await fetch("/api/users/bulk/validate", {
        method: "POST",
        headers: { ...api.getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ csvText })
      });
      const json = await res.json();
      if (!res.ok || !json.success) setErrorMsg(json.error?.message || "Validation failed");
      else setValidationResult(json.data);
    } catch (err) {
      setErrorMsg(errMsg(err) || "Network error");
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!csvText.trim()) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/users/bulk/commit", {
        method: "POST",
        headers: { ...api.getHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ csvText, skipErrors })
      });
      const json = await res.json();
      if (!res.ok || !json.success) setErrorMsg(json.error?.message || "Import failed");
      else setCommitResult(json.data);
    } catch (err) {
      setErrorMsg(errMsg(err) || "Network error");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {presetDepartment && (
        <div className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 border-l-4 border-l-[var(--action-success)] bg-emerald-500/10">
          <div>
            <p className="text-xs font-semibold text-action-success">Preset import key — {presetDepartment.name || presetDepartment.code}</p>
            <p className="text-[11px] text-text-muted mt-0.5">
              Every row&apos;s <code className="font-mono">DEPARTMENT</code> must match this key.
              {presetDepartment.numeric_code ? ` Numeric code: <code className="font-mono">{presetDepartment.numeric_code}</code>.` : ""}
            </p>
          </div>
          <button type="button" onClick={handleDownloadTemplate} className="surface-card inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium hover:bg-bg-elevated">
            <Download className="w-3.5 h-3.5" /> Download preset template
          </button>
        </div>
      )}

      <div className="surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--surface-sunken)] p-4">
        <div>
          <h3 className="text-base font-semibold text-text-primary">{title}</h3>
          <p className="text-xs text-text-secondary mt-0.5">{subtitle}</p>
        </div>
        <button onClick={handleDownloadTemplate} className="surface-card flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-bg-base hover:bg-[var(--surface-raised)] text-text-primary">
          <Download className="w-3.5 h-3.5 text-text-muted" />
          Template
        </button>
      </div>

      {errorMsg && (
        <div className="surface-card flex items-start gap-2.5 p-3 bg-red-500/10 text-xs text-red-500">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="surface-card bg-bg-base p-5 space-y-4">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-text-secondary uppercase">CSV Input</label>
          <div className="flex items-center gap-2">
            <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".csv,text/csv" className="hidden" />
            <button type="button" onClick={() => fileInputRef.current?.click()} className="surface-card flex items-center gap-1.5 px-3 py-1.5 text-xs bg-[var(--primary)]/10 text-[var(--primary)] font-medium">
              <Upload className="w-3.5 h-3.5" />
              Upload .csv
            </button>
          </div>
        </div>

        <textarea rows={4} value={csvText} onChange={(e) => { setCsvText(e.target.value); setValidationResult(null); setCommitResult(null); }} placeholder={placeholder} className="surface-card w-full font-mono text-xs p-3 bg-[var(--surface-sunken)] text-text-primary focus:outline-none focus:ring-1 focus:ring-[var(--primary)]" />

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-text-muted">{footerText}</span>
          <button onClick={handleValidate} disabled={validating || !csvText.trim()} className="surface-card flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[var(--primary)] text-white hover:opacity-90 disabled:opacity-50">
            {validating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
            Validate & Preview
          </button>
        </div>
        <p className="text-[10px] text-text-muted">
          Link rows to a branch with <code className="font-mono">DEPARTMENT ID</code> (the UUID shown on a department
          card) or <code className="font-mono">DEPARTMENT</code> (its code, e.g. CSE). Unknown values are rejected during
          validation.</p>
      </div>

      <CsvValidationPreview
        validationResult={validationResult}
        commitResult={commitResult}
        committing={committing}
        skipErrors={skipErrors}
        setSkipErrors={setSkipErrors}
        onCommit={handleCommit}
      />
    </div>
  );
}
