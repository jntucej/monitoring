"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useState } from "react";
import { Upload, Building2, Download, Loader2, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { getAuthHeaders } from "@/lib/utils";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

const DEPT_TEMPLATE = `code,name,hodEmail
CSE,Computer Science & Engineering,hod.cse@college.edu
ECE,Electronics & Communication Engineering,hod.ece@college.edu
ME,Mechanical Engineering,hod.me@college.edu
CE,Civil Engineering,hod.ce@college.edu`;

export default function AdminDepartmentsImportPage() {
  const [csvText, setCsvText] = useState("");
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [validationResult, setValidationResult] = useState<unknown>(null);
  const [commitResult, setCommitResult] = useState<unknown>(null);
  const [skipErrors, setSkipErrors] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const headers = getAuthHeaders();

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setValidationResult(null);
    setCommitResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => setCsvText((ev.target?.result as string) ?? "");
    reader.readAsText(file);
  };

  const handleValidate = async () => {
    if (!csvText.trim()) { setErrorMsg("Paste or upload CSV first."); return; }
    setValidating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/departments/bulk/validate", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const json = await res.json().catch(() => ({ success: false, error: { message: "Invalid response" } }));
      if (!res.ok || !json.success) { setErrorMsg(json?.error?.message ?? "Validation failed"); }
      else { setValidationResult(json.data); }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Validation failed");
    } finally {
      setValidating(false);
    }
  };

  const handleCommit = async () => {
    if (!csvText.trim()) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/departments/bulk/commit", {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText, skipErrors }),
      });
      const json = await res.json().catch(() => ({ success: false, error: { message: "Invalid response" } }));
      if (!res.ok || !json.success) { setErrorMsg(json?.error?.message ?? "Commit failed"); }
      else { setCommitResult(json.data); }
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Commit failed");
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Bulk import departments/branches from CSV."
        why="Bulk import lets you create many departments at once for large restructures."
        contextLabel="Department Bulk Import"
        statusTone="info"
        statusSummary="Upload a CSV to create departments in bulk."
        primaryAction={{ label: "Departments", href: "/admin/departments" }}
      />
      <PageHeader title="Department Bulk Import" subtitle="Create departments/branches from CSV" />
      <WidgetBoundary name="DeptImport" title="Department Bulk Import">
        <div className="space-y-4 p-4">
          <div className="flex items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 rounded border border-border bg-bg-surface px-3 py-2 text-xs hover:bg-bg-elevated">
              <Upload className="w-4 h-4" /> Upload CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileUpload} />
            </label>
            <button
              type="button"
              onClick={handleValidate}
              disabled={validating || !csvText.trim()}
              className="rounded bg-indigo-600 px-3 py-1.5 text-xs text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {validating ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : "Validate"}
            </button>
            <button
              type="button"
              onClick={handleCommit}
              disabled={committing || !csvText.trim()}
              className="rounded bg-emerald-600 px-3 py-1.5 text-xs text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {committing ? <Loader2 className="w-3.5 h-3.5 animate-spin inline" /> : "Commit"}
            </button>
          </div>
          <textarea
            className="w-full rounded border border-border bg-input p-2 text-xs font-mono min-h-[120px]"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={DEPT_TEMPLATE}
          />
          {errorMsg && (
            <div className="text-xs text-action-danger flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" /> {errorMsg}
            </div>
          )}
          {validationResult != null && (
            <pre className="text-xs bg-bg-elevated p-2 rounded overflow-auto max-h-40">{JSON.stringify(validationResult, null, 2)}</pre>
          )}
          {commitResult != null && (
            <pre className="text-xs bg-bg-elevated p-2 rounded overflow-auto max-h-40">{JSON.stringify(commitResult, null, 2)}</pre>
          )}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
