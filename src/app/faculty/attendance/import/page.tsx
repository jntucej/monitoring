"use client";

import React, { useState, useCallback } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { getAuthHeaders } from "@/lib/utils";
import {
  Upload, Download, CheckCircle2, AlertTriangle, Loader2,
  Users, Calendar, ArrowRight, ArrowLeft, FileText,
} from "lucide-react";

type Step = 1 | 2 | 3 | 4;

interface ClassOption {
  id: string;
  name: string;
  year: number;
  section: string;
  totalStudents: number;
}

interface ImportError {
  row: number;
  roll: string;
  field: string;
  message: string;
  suggestion: string;
}

interface ImportResult {
  imported: number;
  skipped: number;
  total: number;
  errors: ImportError[];
  summary: { total_rows: number; imported: number; skipped: number; error_count: number };
}

export default function AttendanceImportPage() {
  const [step, setStep] = useState<Step>(1);
  const [selectedClass, setSelectedClass] = useState<string>("");
  const [csvText, setCsvText] = useState<string>("");
  const [fileName, setFileName] = useState<string>("");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { data: classesData } = useApiResource("/api/faculty/my-classes");
  const classes: ClassOption[] = (classesData as any)?.data ?? [];

  const handleFileUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setCsvText(ev.target?.result as string);
    };
    reader.readAsText(file);
  }, []);

  const handleDownloadTemplate = useCallback(async () => {
    if (!selectedClass) return;
    const res = await fetch(`/api/faculty/attendance/import/template?classId=${selectedClass}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedClass]);

  const handleImport = useCallback(async () => {
    if (!selectedClass || !csvText) return;
    setImporting(true);
    setError(null);
    try {
      const res = await fetch("/api/faculty/attendance/import", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ classId: selectedClass, csv: csvText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message || "Something went wrong. Please try again.");
        return;
      }
      setResult(data?.data ?? data);
      setStep(4);
    } catch {
      setError("Could not connect to the server. Please check your internet connection and try again.");
    } finally {
      setImporting(false);
    }
  }, [selectedClass, csvText]);

  const selectedClassInfo = classes.find((c) => c.id === selectedClass);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Import Attendance</h1>
        <p className="text-muted-foreground mt-1">
          Follow the steps below to import attendance records.
        </p>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 text-sm">
        {[1, 2, 3, 4].map((s) => (
          <div key={s} className="flex items-center gap-1">
            <span className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
              step >= s ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}>
              {s}
            </span>
            {s < 4 && <ArrowRight className="w-4 h-4 text-muted-foreground" />}
          </div>
        ))}
        <span className="ml-2 text-muted-foreground">
          {step === 1 && "Choose Class"}
          {step === 2 && "Add Attendance"}
          {step === 3 && "Review"}
          {step === 4 && "Complete"}
        </span>
      </div>

      {/* Step 1: Choose Class */}
      {step === 1 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Which class are you taking attendance for?</h2>
          <div className="space-y-2">
            {classes.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedClass(c.id)}
                className={`w-full text-left p-4 rounded-lg border transition-colors ${
                  selectedClass === c.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                }`}
              >
                <div className="font-medium">{c.name} — Year {c.year} — Section {c.section}</div>
                <div className="text-sm text-muted-foreground">{c.totalStudents} students</div>
              </button>
            ))}
            {classes.length === 0 && (
              <div className="text-center py-8 text-muted-foreground">
                <Users className="w-12 h-12 mx-auto mb-2 opacity-50" />
                <p>No classes assigned to you yet.</p>
                <p className="text-sm">Contact your administrator if this is incorrect.</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setStep(2)}
            disabled={!selectedClass}
            className="w-full py-3 bg-primary text-primary-foreground rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            Continue <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Step 2: Add Attendance */}
      {step === 2 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">How would you like to add attendance?</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Option 1: Online */}
            <a
              href="/faculty/attendance/take"
              className="p-6 rounded-lg border border-border hover:border-primary transition-colors space-y-2"
            >
              <div className="font-semibold text-lg">Mark Attendance Online</div>
              <p className="text-sm text-muted-foreground">
                Recommended for beginners. See your student list and mark present or absent directly.
              </p>
              <div className="text-xs text-primary font-medium">No file needed →</div>
            </a>

            {/* Option 2: CSV Upload */}
            <div className="p-6 rounded-lg border border-border space-y-3">
              <div className="font-semibold text-lg">Upload Attendance File</div>
              <p className="text-sm text-muted-foreground">
                For faculty who already maintain attendance in Excel or a spreadsheet.
              </p>
              <button
                onClick={handleDownloadTemplate}
                className="flex items-center gap-2 text-sm text-primary hover:underline"
              >
                <Download className="w-4 h-4" />
                Download ready-made student list
              </button>
              <div className="text-xs text-muted-foreground">
                1. Download the template above. 2. Fill in attendance details. 3. Upload here.
              </div>
              <label className="flex items-center justify-center gap-2 w-full py-3 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors">
                <Upload className="w-5 h-5" />
                <span>{fileName || "Choose file to upload"}</span>
                <input type="file" accept=".csv" onChange={handleFileUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setStep(1)}
              className="flex-1 py-3 border border-border rounded-lg font-medium flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={() => setStep(3)}
              disabled={!csvText}
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              Review <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Review */}
      {step === 3 && (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Review your attendance before importing</h2>

          {error && (
            <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium">Something went wrong</div>
                <div className="text-sm">{error}</div>
              </div>
            </div>
          )}

          <div className="p-4 rounded-lg bg-muted/50 border border-border">
            <div className="flex items-center gap-2 text-sm">
              <FileText className="w-4 h-4" />
              <span className="font-medium">{fileName}</span>
              <span className="text-muted-foreground">({csvText.split("\n").length - 1} data rows)</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setStep(2)}
              className="flex-1 py-3 border border-border rounded-lg font-medium flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={handleImport}
              disabled={importing || !csvText}
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-lg font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              {importing ? "Importing..." : "Import Attendance"}
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Complete */}
      {step === 4  && !!result && (
        <div className="space-y-4">
          <div className="text-center py-6">
            <CheckCircle2 className="w-16 h-16 mx-auto text-green-500 mb-3" />
            <h2 className="text-2xl font-bold">Attendance Imported Successfully</h2>
            <p className="text-muted-foreground mt-1">
              {selectedClassInfo?.name} — Year {selectedClassInfo?.year} — Section {selectedClassInfo?.section}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 text-center">
            <div className="p-4 rounded-lg bg-green-50 border border-green-200">
              <div className="text-3xl font-bold text-green-600">{result.imported}</div>
              <div className="text-sm text-green-700">Records imported</div>
            </div>
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200">
              <div className="text-3xl font-bold text-amber-600">{result.skipped}</div>
              <div className="text-sm text-amber-700">Rows skipped</div>
            </div>
            <div className="p-4 rounded-lg bg-blue-50 border border-blue-200">
              <div className="text-3xl font-bold text-blue-600">{result.total}</div>
              <div className="text-sm text-blue-700">Total rows</div>
            </div>
          </div>

          {result.errors.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-semibold text-amber-700">Issues that need your attention</h3>
              {result.errors.map((err, i) => (
                <div key={i} className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-sm">
                  <div className="font-medium">Row {err.row} — {err.roll || "Unknown student"}</div>
                  <div className="text-amber-800">{err.message}</div>
                  <div className="text-amber-600 text-xs mt-1">💡 {err.suggestion}</div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2 text-sm text-muted-foreground">
            <p>✓ Attendance is saved and available in the class register.</p>
            <p>✓ Authorized faculty can review the imported records.</p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => { setStep(1); setSelectedClass(""); setCsvText(""); setFileName(""); setResult(null); setError(null); }}
              className="flex-1 py-3 border border-border rounded-lg font-medium"
            >
              Import Another Class
            </button>
            <a
              href="/faculty/attendance"
              className="flex-1 py-3 bg-primary text-primary-foreground rounded-lg font-medium text-center"
            >
              View Attendance Register
            </a>
          </div>
        </div>
      )}
    </div>
  );
}